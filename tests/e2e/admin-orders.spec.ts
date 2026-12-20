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
  return `e2e-m505-${label}-${uniqueSuffix()}@example.com`;
}

function uniqueOrderNo(prefix: string, index: number): string {
  return `MM209912${String(Date.now()).slice(-8)}${String(index).padStart(2, "0")}${Math.floor(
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
  await registerViaUi(page, { nickname: "订单管理测试员", email });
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

async function insertCustomerUser(
  sql: ReturnType<typeof getSql>,
  input: { id: string; name: string; email: string },
) {
  const now = new Date().toISOString();
  await sql`
    INSERT INTO "User" (
      id, name, email, "emailVerified", role, "createdAt", "updatedAt"
    )
    VALUES (
      ${input.id}, ${input.name}, ${input.email}, false, ${"USER"},
      ${now}, ${now}
    )
  `;
}

async function insertOrder(
  sql: ReturnType<typeof getSql>,
  input: {
    id: string;
    orderNo: string;
    userId: string;
    status:
      | "PENDING_SHIPMENT"
      | "SHIPPED"
      | "COMPLETED"
      | "CANCELLED";
    productId: string;
    productName: string;
    unitPriceCents: number;
    quantity: number;
    createdAt: string;
    recipientName?: string;
    recipientPhone?: string;
    address?: string;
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
      ${input.status}::"OrderStatus",
      ${input.recipientName ?? "测试收货人"},
      ${input.recipientPhone ?? "13800138000"},
      ${input.address ?? "云南省保山市隆阳区测试路 1 号"},
      ${lineTotalCents}, 0, 0, ${lineTotalCents}, ${"MOCK"},
      ${randomUUID()}, ${input.createdAt}, ${now}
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

function orderRows(page: Page) {
  return page.locator('table[aria-label="订单列表"] tbody tr');
}

async function fillAndSubmitOrderFilters(
  page: Page,
  input: {
    q?: string;
    status?: "ALL" | "PENDING_SHIPMENT" | "SHIPPED" | "COMPLETED" | "CANCELLED";
    from?: string;
    to?: string;
  },
) {
  if (input.q !== undefined) {
    await page.getByLabel("搜索订单号或顾客邮箱").fill(input.q);
  }
  if (input.status !== undefined) {
    await page.getByLabel("订单状态").selectOption(input.status);
  }
  if (input.from !== undefined) {
    await page.getByLabel("开始日期").fill(input.from);
  }
  if (input.to !== undefined) {
    await page.getByLabel("结束日期").fill(input.to);
  }
  await Promise.all([
    page.waitForURL((url) => {
      if (url.pathname !== "/admin/orders") {
        return false;
      }
      if (
        input.q !== undefined &&
        url.searchParams.get("q") !== (input.q.trim() || null)
      ) {
        return false;
      }
      if (
        input.status !== undefined &&
        url.searchParams.get("status") !== input.status
      ) {
        return false;
      }
      if (
        input.from !== undefined &&
        url.searchParams.get("from") !== input.from
      ) {
        return false;
      }
      if (
        input.to !== undefined &&
        url.searchParams.get("to") !== input.to
      ) {
        return false;
      }
      return true;
    }),
    page.getByRole("button", { name: "筛选", exact: true }).click(),
  ]);
}

test.describe("后台订单列表与详情（M5-05 / AAC-05 查看部分）", () => {
  test.describe.configure({ timeout: 150_000 });

  test("列表字段、订单号/邮箱搜索、状态/日期筛选、URL 持久化与重置", async ({
    page,
  }) => {
    const sql = getSql();
    const stamp = uniqueSuffix();
    const prefix = `e2e-m505-${stamp}`;
    const customerAId = `e2e-m505-a-${stamp}`;
    const customerBId = `e2e-m505-b-${stamp}`;
    const customerAEmail = `${prefix}-a@example.com`;
    const customerBEmail = `${prefix}-b@example.com`;
    const adminUserId = await createAdminUser(page, "list-admin");
    const product = await getProductBySlug(sql, PRODUCT_SLUG);
    const orderIds: string[] = [];

    try {
      await insertCustomerUser(sql, {
        id: customerAId,
        name: "订单筛选顾客 A",
        email: customerAEmail,
      });
      await insertCustomerUser(sql, {
        id: customerBId,
        name: "订单筛选顾客 B",
        email: customerBEmail,
      });

      const orderA1 = {
        id: `e2e-m505-a1-${stamp}`,
        orderNo: uniqueOrderNo(stamp, 1),
      };
      const orderA2 = {
        id: `e2e-m505-a2-${stamp}`,
        orderNo: uniqueOrderNo(stamp, 2),
      };
      const orderB1 = {
        id: `e2e-m505-b1-${stamp}`,
        orderNo: uniqueOrderNo(stamp, 3),
      };
      const orderB2 = {
        id: `e2e-m505-b2-${stamp}`,
        orderNo: uniqueOrderNo(stamp, 4),
      };
      orderIds.push(orderA1.id, orderA2.id, orderB1.id, orderB2.id);

      // 上海自然日边界：12-19 23:59:59 / 12-20 00:00:00 / 12-20 23:59:59 / 12-21 00:00:00
      await insertOrder(sql, {
        ...orderA1,
        userId: customerAId,
        status: "PENDING_SHIPMENT",
        productId: product.id,
        productName: "订单列表测试咖啡",
        unitPriceCents: 5800,
        quantity: 1,
        createdAt: "2026-12-19T15:59:59.000Z",
      });
      await insertOrder(sql, {
        ...orderA2,
        userId: customerAId,
        status: "SHIPPED",
        productId: product.id,
        productName: "订单列表测试咖啡",
        unitPriceCents: 6800,
        quantity: 1,
        createdAt: "2026-12-19T16:00:00.000Z",
      });
      await insertOrder(sql, {
        ...orderB1,
        userId: customerBId,
        status: "COMPLETED",
        productId: product.id,
        productName: "订单列表测试咖啡",
        unitPriceCents: 8800,
        quantity: 1,
        createdAt: "2026-12-20T15:59:59.000Z",
      });
      await insertOrder(sql, {
        ...orderB2,
        userId: customerBId,
        status: "CANCELLED",
        productId: product.id,
        productName: "订单列表测试咖啡",
        unitPriceCents: 7800,
        quantity: 1,
        createdAt: "2026-12-20T16:00:00.000Z",
      });

      await page.goto(`/admin/orders?q=${encodeURIComponent(prefix)}`);
      await expect(
        page.getByRole("heading", { level: 1, name: "订单管理" }),
      ).toBeVisible();
      await expect(page.getByRole("table", { name: "订单列表" })).toBeVisible();
      await expect(page.getByRole("columnheader")).toHaveText([
        "订单号",
        "顾客邮箱",
        "金额",
        "状态",
        "下单时间",
        "操作",
      ]);
      await expect(orderRows(page)).toHaveCount(4);

      const rowA1 = page.getByRole("row", { name: new RegExp(orderA1.orderNo) });
      await expect(rowA1).toContainText(customerAEmail);
      await expect(rowA1).toContainText("¥58.00");
      await expect(rowA1).toContainText("待发货");
      await expect(rowA1).toContainText("2026-12-19 23:59");
      await expect(
        rowA1.getByRole("link", { name: `查看订单 ${orderA1.orderNo}` }),
      ).toHaveAttribute(
        "href",
        `/admin/orders/${orderA1.id}`,
      );

      // 按订单号搜索。
      await fillAndSubmitOrderFilters(page, { q: orderA2.orderNo });
      await expect(orderRows(page)).toHaveCount(1);
      await expect(orderRows(page).first()).toContainText(orderA2.orderNo);
      await expect(orderRows(page).first()).toContainText("已发货");

      // 按顾客邮箱搜索：两名顾客各自订单，时间倒序。
      await fillAndSubmitOrderFilters(page, {
        q: customerAEmail,
        status: "ALL",
      });
      await expect(orderRows(page)).toHaveCount(2);
      const aRowsText = await orderRows(page).allTextContents();
      expect(aRowsText[0]).toContain(orderA2.orderNo);
      expect(aRowsText[1]).toContain(orderA1.orderNo);

      // 关键词 + 状态组合筛选，URL 持久化。
      await page.goto(
        `/admin/orders?q=${encodeURIComponent(prefix)}&status=SHIPPED`,
      );
      const shippedUrl = new URL(page.url());
      expect(shippedUrl.searchParams.get("q")).toBe(prefix);
      expect(shippedUrl.searchParams.get("status")).toBe("SHIPPED");
      await expect(orderRows(page)).toHaveCount(1);
      await expect(orderRows(page).first()).toContainText(orderA2.orderNo);
      await expect(page.getByLabel("订单状态")).toHaveValue("SHIPPED");

      // 反向日期范围（from > to）视为无效日期筛选，关键词仍生效。
      await page.goto(
        `/admin/orders?q=${encodeURIComponent(prefix)}&from=2026-12-21&to=2026-12-20`,
      );
      await expect(page.getByLabel("开始日期")).toHaveValue("");
      await expect(page.getByLabel("结束日期")).toHaveValue("");
      await expect(orderRows(page)).toHaveCount(4);

      // 日期筛选按上海自然日闭区间：2026-12-20 仅命中 A2 与 B1。
      await page.goto(
        `/admin/orders?q=${encodeURIComponent(prefix)}&from=2026-12-20&to=2026-12-20`,
      );
      await expect(orderRows(page)).toHaveCount(2);
      const dayRows = await orderRows(page).allTextContents();
      expect(dayRows[0]).toContain(orderB1.orderNo);
      expect(dayRows[1]).toContain(orderA2.orderNo);

      // 空结果状态与重置筛选。
      await fillAndSubmitOrderFilters(page, {
        q: `no-such-order-${stamp}`,
        status: "ALL",
        from: "",
        to: "",
      });
      await expect(orderRows(page)).toHaveCount(0);
      await expect(page.getByText("没有找到符合条件的订单")).toBeVisible();
      await Promise.all([
        page.waitForURL(
          (resetUrl) =>
            resetUrl.pathname === "/admin/orders" &&
            resetUrl.search === "",
        ),
        page.getByRole("link", { name: "重置筛选" }).click(),
      ]);
      await expect(page.getByLabel("搜索订单号或顾客邮箱")).toHaveValue("");
      await expect(page.getByLabel("订单状态")).toHaveValue("ALL");
      await expect(page.getByLabel("开始日期")).toHaveValue("");
      await expect(page.getByLabel("结束日期")).toHaveValue("");

      // 非法筛选参数被忽略并回退默认。
      await page.goto(
        "/admin/orders?status=HACK&from=2026-02-30&to=bad&page=abc",
      );
      await expect(page.getByLabel("订单状态")).toHaveValue("ALL");
      await expect(page.getByLabel("开始日期")).toHaveValue("");
      await expect(page.getByLabel("结束日期")).toHaveValue("");
      await expect(page.getByRole("heading", { name: "订单管理" })).toBeVisible();
    } finally {
      for (const id of orderIds) {
        await sql`DELETE FROM "Order" WHERE id = ${id}`;
      }
      await deleteTestUser(sql, customerAId);
      await deleteTestUser(sql, customerBId);
      await deleteTestUser(sql, adminUserId);
    }
  });

  test("每页 20 条分页；详情展示商品快照、收货信息、顾客邮箱与状态；不存在返回 404", async ({
    page,
  }) => {
    const sql = getSql();
    const stamp = uniqueSuffix();
    const customerId = `e2e-m505-page-${stamp}`;
    const customerEmail = uniqueEmail("page-customer");
    const adminUserId = await createAdminUser(page, "page-admin");
    const product = await getProductBySlug(sql, PRODUCT_SLUG);
    const orderIds: string[] = [];
    const orderNos: string[] = [];

    try {
      await insertCustomerUser(sql, {
        id: customerId,
        name: "分页详情顾客",
        email: customerEmail,
      });

      for (let index = 1; index <= 22; index += 1) {
        const id = `e2e-m505-page-${stamp}-${String(index).padStart(2, "0")}`;
        const orderNo = uniqueOrderNo(stamp, index);
        orderIds.push(id);
        orderNos.push(orderNo);
        const isTarget = index === 1;
        await insertOrder(sql, {
          id,
          orderNo,
          userId: customerId,
          status: isTarget ? "SHIPPED" : "PENDING_SHIPMENT",
          productId: product.id,
          productName: isTarget ? "详情快照咖啡" : "分页测试咖啡",
          unitPriceCents: isTarget ? 5800 : 1000,
          quantity: isTarget ? 2 : 1,
          createdAt: `2026-12-01T00:${String(index).padStart(2, "0")}:00.000Z`,
          recipientName: isTarget ? "详情收货人" : undefined,
          recipientPhone: isTarget ? "13900139000" : undefined,
          address: isTarget ? "云南省保山市隆阳区详情路 88 号" : undefined,
        });
      }

      const filteredUrl = `/admin/orders?q=${encodeURIComponent(customerEmail)}`;
      await page.goto(filteredUrl);
      await expect(orderRows(page)).toHaveCount(20);
      await expect(
        page.getByText("共 22 笔订单，当前显示第 1-20 笔"),
      ).toBeVisible();
      const pagination = page.getByRole("navigation", { name: "分页" });
      await expect(pagination).toContainText("第 1 / 2 页");
      await expect(
        pagination.getByRole("button", { name: "上一页" }),
      ).toBeDisabled();

      await pagination.getByRole("link", { name: "下一页" }).click();
      await expect(page).toHaveURL(/page=2/);
      const page2Url = new URL(page.url());
      expect(page2Url.searchParams.get("q")).toBe(customerEmail);
      await expect(orderRows(page)).toHaveCount(2);
      await expect(
        page.getByText("共 22 笔订单，当前显示第 21-22 笔"),
      ).toBeVisible();
      await expect(pagination).toContainText("第 2 / 2 页");

      // 越界页码收敛到末页。
      await page.goto(`${filteredUrl}&page=99`);
      await expect(orderRows(page)).toHaveCount(2);
      await expect(pagination).toContainText("第 2 / 2 页");

      // 从列表进入最旧订单（目标详情）查看快照与 PII。
      const targetRow = page.getByRole("row", {
        name: new RegExp(orderNos[0]),
      });
      await targetRow
        .getByRole("link", { name: `查看订单 ${orderNos[0]}` })
        .click();
      await expect(page).toHaveURL(
        `${BASE_URL}/admin/orders/${orderIds[0]}`,
      );
      await expect(
        page.getByRole("heading", { level: 1, name: "订单详情" }),
      ).toBeVisible();
      await expect(page.getByTestId("admin-order-number")).toHaveText(
        orderNos[0],
      );
      await expect(page.getByTestId("admin-order-customer-email")).toHaveText(
        customerEmail,
      );
      await expect(page.getByText("分页详情顾客")).toBeVisible();
      await expect(page.getByText("已发货").first()).toBeVisible();
      await expect(page.getByText("详情收货人")).toBeVisible();
      await expect(page.getByText("13900139000")).toBeVisible();
      await expect(
        page.getByText("云南省保山市隆阳区详情路 88 号"),
      ).toBeVisible();
      await expect(page.getByText("详情快照咖啡")).toBeVisible();
      await expect(page.getByText("200g · ¥58.00 × 2")).toBeVisible();
      await expect(page.getByText("¥116.00").first()).toBeVisible();
      await expect(page.getByText("模拟支付")).toBeVisible();

      await page.getByRole("link", { name: "返回订单列表" }).first().click();
      await expect(page).toHaveURL(`${BASE_URL}/admin/orders`);

      // 不存在的订单返回 404。
      const missing = await page.goto(
        `/admin/orders/does-not-exist-${stamp}`,
      );
      expect(missing?.status()).toBe(404);
    } finally {
      for (const id of orderIds) {
        await sql`DELETE FROM "Order" WHERE id = ${id}`;
      }
      await deleteTestUser(sql, customerId);
      await deleteTestUser(sql, adminUserId);
    }
  });

  test("匿名与普通用户无法访问后台订单页面，响应不泄露顾客 PII", async ({
    browser,
  }) => {
    const sql = getSql();
    const stamp = uniqueSuffix();
    const customerId = `e2e-m505-pii-${stamp}`;
    const customerEmail = uniqueEmail("pii-customer");
    const orderId = `e2e-m505-pii-order-${stamp}`;
    const orderNo = uniqueOrderNo(stamp, 99);
    const recipientName = "敏感收货人";
    const recipientPhone = "13700137000";
    const address = "上海市浦东新区敏感路 66 号";
    const product = await getProductBySlug(sql, PRODUCT_SLUG);

    const anonContext = await browser.newContext();
    const anonPage = await anonContext.newPage();
    const userContext = await browser.newContext();
    const userPage = await userContext.newPage();
    const normalEmail = uniqueEmail("pii-normal");
    let normalUserId = "";

    try {
      await insertCustomerUser(sql, {
        id: customerId,
        name: "敏感顾客",
        email: customerEmail,
      });
      await insertOrder(sql, {
        id: orderId,
        orderNo,
        userId: customerId,
        status: "PENDING_SHIPMENT",
        productId: product.id,
        productName: "敏感订单商品",
        unitPriceCents: 5800,
        quantity: 1,
        createdAt: "2026-12-18T04:00:00.000Z",
        recipientName,
        recipientPhone,
        address,
      });

      // 匿名访问列表与详情：跳转登录，不渲染任何后台内容。
      await anonPage.goto("/admin/orders");
      await expect(anonPage).toHaveURL(/\/login/);
      expect(new URL(anonPage.url()).pathname).toBe("/login");
      await expect(
        anonPage.getByRole("heading", { level: 1, name: "登录账号" }),
      ).toBeVisible();

      await anonPage.goto(`/admin/orders/${orderId}`);
      await expect(anonPage).toHaveURL(/\/login/);
      expect(new URL(anonPage.url()).pathname).toBe("/login");
      await expect(
        anonPage.getByRole("heading", { level: 1, name: "登录账号" }),
      ).toBeVisible();
      const anonContent = await anonPage.content();
      for (const pii of [
        customerEmail,
        recipientName,
        recipientPhone,
        address,
        orderNo,
      ]) {
        expect(anonContent).not.toContain(pii);
      }

      // 普通用户直接访问列表与详情：被重定向回首页，不泄露任何 PII。
      await registerViaUi(userPage, {
        nickname: "普通权限测试员",
        email: normalEmail,
      });
      normalUserId = await getUserIdByEmail(sql, normalEmail);

      await userPage.goto("/admin/orders");
      await expect(userPage).toHaveURL(`${BASE_URL}/`);
      let userContent = await userPage.content();
      await expect(
        userPage.getByRole("heading", { level: 1, name: "订单管理" }),
      ).toHaveCount(0);
      for (const pii of [customerEmail, recipientName, recipientPhone, address, orderNo]) {
        expect(userContent).not.toContain(pii);
      }

      await userPage.goto(`/admin/orders/${orderId}`);
      await expect(userPage).toHaveURL(`${BASE_URL}/`);
      userContent = await userPage.content();
      await expect(
        userPage.getByRole("heading", { level: 1, name: "订单详情" }),
      ).toHaveCount(0);
      for (const pii of [customerEmail, recipientName, recipientPhone, address, orderNo]) {
        expect(userContent).not.toContain(pii);
      }
    } finally {
      await sql`DELETE FROM "Order" WHERE id = ${orderId}`;
      await deleteTestUser(sql, customerId);
      await deleteTestUser(sql, normalUserId);
      await anonContext.close();
      await userContext.close();
    }
  });
});
