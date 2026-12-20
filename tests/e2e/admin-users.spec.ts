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
  return `e2e-m508-${label}-${uniqueSuffix()}@example.com`;
}

function uniqueOrderNo(index: number): string {
  return `MM209916${String(Date.now()).slice(-8)}${String(index).padStart(2, "0")}${Math.floor(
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
  await registerViaUi(page, { nickname: "用户列表测试员", email });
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
  input: {
    id: string;
    name: string;
    email: string;
    createdAt?: string;
  },
) {
  const now = input.createdAt ?? new Date().toISOString();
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
    status: "PENDING_SHIPMENT" | "SHIPPED" | "COMPLETED" | "CANCELLED";
    productId: string;
    totalCents: number;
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
      ${input.id}, ${input.orderNo}, ${input.userId},
      ${input.status}::"OrderStatus",
      ${"用户列表收货人"}, ${"13800138000"},
      ${"云南省保山市隆阳区用户列表测试路 1 号"},
      ${input.totalCents}, 0, 0, ${input.totalCents}, ${"MOCK"},
      ${randomUUID()}, ${now}, ${now}
    )
  `;
  await sql`
    INSERT INTO "OrderItem" (
      id, "orderId", "productId", "productName", "productSpec",
      "unitPriceCents", "imageUrl", quantity, "lineTotalCents"
    )
    VALUES (
      ${randomUUID()}, ${input.id}, ${input.productId}, ${"用户列表测试快照"},
      ${"200g"}, ${input.totalCents},
      ${"/images/products/yunnan-baoshan-honey.webp"},
      1, ${input.totalCents}
    )
  `;
}

function userRows(page: Page) {
  return page.locator('table[aria-label="用户列表"] tbody tr');
}

test.describe("后台只读用户列表（M5-08 / AAC-07）", () => {
  test.describe.configure({ timeout: 150_000 });

  test("展示昵称/邮箱/注册时间/订单数/累计消费，支持搜索、URL 持久化、重置与跳转订单", async ({
    page,
  }) => {
    const sql = getSql();
    const stamp = uniqueSuffix();
    const prefix = `e2e-m508-${stamp}`;
    const userAId = `e2e-m508-a-${stamp}`;
    const userBId = `e2e-m508-b-${stamp}`;
    const userAName = `咖啡老客${stamp}`;
    const userBName = `新客${stamp}`;
    const userAEmail = `${prefix}-a@example.com`;
    const userBEmail = `${prefix}-b@example.com`;
    const adminUserId = await createAdminUser(page, "list-admin");
    const product = await getProductBySlug(sql, PRODUCT_SLUG);
    const orderIds: string[] = [];

    try {
      await insertCustomerUser(sql, {
        id: userAId,
        name: userAName,
        email: userAEmail,
        createdAt: "2026-12-01T04:00:00.000Z",
      });
      await insertCustomerUser(sql, {
        id: userBId,
        name: userBName,
        email: userBEmail,
        createdAt: "2026-12-02T04:00:00.000Z",
      });

      const orderSpecs: Array<{
        index: number;
        status: "PENDING_SHIPMENT" | "SHIPPED" | "COMPLETED" | "CANCELLED";
        totalCents: number;
      }> = [
        { index: 1, status: "PENDING_SHIPMENT", totalCents: 5800 },
        { index: 2, status: "SHIPPED", totalCents: 6800 },
        { index: 3, status: "COMPLETED", totalCents: 8800 },
        { index: 4, status: "CANCELLED", totalCents: 9900 },
      ];
      for (const spec of orderSpecs) {
        const id = `e2e-m508-order-${stamp}-${spec.index}`;
        orderIds.push(id);
        await insertOrder(sql, {
          id,
          orderNo: uniqueOrderNo(spec.index),
          userId: userAId,
          status: spec.status,
          productId: product.id,
          totalCents: spec.totalCents,
        });
      }

      await page.goto(`/admin/users?q=${encodeURIComponent(prefix)}`);
      await expect(
        page.getByRole("heading", { level: 1, name: "用户列表" }),
      ).toBeVisible();
      await expect(page.getByRole("table", { name: "用户列表" })).toBeVisible();
      await expect(page.getByRole("columnheader")).toHaveText([
        "昵称",
        "邮箱",
        "注册时间",
        "订单数",
        "累计消费",
        "操作",
      ]);
      await expect(userRows(page)).toHaveCount(2);

      const rowA = page.getByRole("row", { name: new RegExp(userAEmail) });
      await expect(rowA).toContainText(userAName);
      await expect(rowA).toContainText("2026-12-01 12:00");
      await expect(rowA).toContainText("4");
      await expect(rowA).toContainText("¥214.00");

      const rowB = page.getByRole("row", { name: new RegExp(userBEmail) });
      await expect(rowB).toContainText(userBName);
      await expect(rowB).toContainText("2026-12-02 12:00");
      await expect(rowB).toContainText("0");
      await expect(rowB).toContainText("¥0.00");

      const ordersLink = rowA.getByRole("link", {
        name: `查看订单：${userAName}`,
      });
      await expect(ordersLink).toHaveAttribute(
        "href",
        `/admin/orders?q=${encodeURIComponent(userAEmail)}`,
      );

      // 只读：行内没有编辑/禁用/删除/改角色等控件。
      await expect(rowA.getByRole("button")).toHaveCount(0);
      await expect(rowA.getByRole("link")).toHaveCount(1);
      await expect(
        page.getByRole("button", { name: /编辑|禁用|删除|改角色|重置密码/ }),
      ).toHaveCount(0);
      await expect(
        page.getByRole("link", { name: /编辑|禁用|删除|改角色|重置密码/ }),
      ).toHaveCount(0);

      // 按昵称搜索：刷新后保留条件。
      await page.getByLabel("搜索昵称或邮箱").fill(userAName);
      await Promise.all([
        page.waitForURL(
          (url) =>
            url.pathname === "/admin/users" &&
            url.searchParams.get("q") === userAName,
        ),
        page.getByRole("button", { name: "筛选", exact: true }).click(),
      ]);
      await expect(userRows(page)).toHaveCount(1);
      await expect(userRows(page).first()).toContainText(userAEmail);
      await page.reload();
      await expect(page.getByLabel("搜索昵称或邮箱")).toHaveValue(userAName);
      await expect(userRows(page)).toHaveCount(1);

      // 按邮箱搜索。
      await page.getByLabel("搜索昵称或邮箱").fill(userBEmail);
      await Promise.all([
        page.waitForURL(
          (url) =>
            url.pathname === "/admin/users" &&
            url.searchParams.get("q") === userBEmail,
        ),
        page.getByRole("button", { name: "筛选", exact: true }).click(),
      ]);
      await expect(userRows(page)).toHaveCount(1);
      await expect(userRows(page).first()).toContainText(userBName);

      // 重置回完整列表。
      await Promise.all([
        page.waitForURL(
          (url) =>
            url.pathname === "/admin/users" && url.search === "",
        ),
        page.getByRole("link", { name: "重置", exact: true }).click(),
      ]);
      await expect(page.getByLabel("搜索昵称或邮箱")).toHaveValue("");
      await expect(userRows(page).first()).toBeVisible();

      // 空结果与非法参数回退。
      await page.goto(
        `/admin/users?q=${encodeURIComponent(`no-such-user-${stamp}`)}`,
      );
      await expect(
        page.getByText("没有找到符合条件的用户"),
      ).toBeVisible();
      await Promise.all([
        page.waitForURL(
          (url) =>
            url.pathname === "/admin/users" && url.search === "",
        ),
        page.getByRole("link", { name: "重置搜索" }).click(),
      ]);
      await expect(page.getByRole("heading", { name: "用户列表" })).toBeVisible();
      await page.goto("/admin/users?page=abc&q=");
      await expect(page.getByLabel("搜索昵称或邮箱")).toHaveValue("");
      await expect(userRows(page).first()).toBeVisible();

      // 从用户行跳转到该用户订单筛选结果（包含已取消订单共 4 笔）。
      await page.goto(`/admin/users?q=${encodeURIComponent(prefix)}`);
      await page
        .getByRole("row", { name: new RegExp(userAEmail) })
        .getByRole("link", { name: `查看订单：${userAName}` })
        .click();
      await expect(page).toHaveURL(/\/admin\/orders\?q=/);
      const ordersUrl = new URL(page.url());
      expect(ordersUrl.pathname).toBe("/admin/orders");
      expect(ordersUrl.searchParams.get("q")).toBe(userAEmail);
      const orderRows = page.locator(
        'table[aria-label="订单列表"] tbody tr',
      );
      await expect(orderRows).toHaveCount(4);
      for (const rowText of await orderRows.allTextContents()) {
        expect(rowText).toContain(userAEmail);
      }
    } finally {
      for (const id of orderIds) {
        await sql`DELETE FROM "Order" WHERE id = ${id}`;
      }
      await deleteTestUser(sql, userAId);
      await deleteTestUser(sql, userBId);
      await deleteTestUser(sql, adminUserId);
    }
  });

  test("每页 20 位用户，翻页保留搜索词且越界页码收敛到末页", async ({
    page,
  }) => {
    const sql = getSql();
    const stamp = uniqueSuffix();
    const prefix = `e2e-m508-page-${stamp}`;
    const adminUserId = await createAdminUser(page, "page-admin");
    const userIds: string[] = [];

    try {
      for (let index = 1; index <= 22; index += 1) {
        const id = `e2e-m508-page-${stamp}-${String(index).padStart(2, "0")}`;
        userIds.push(id);
        await insertCustomerUser(sql, {
          id,
          name: `分页用户${stamp}-${String(index).padStart(2, "0")}`,
          email: `${prefix}-${String(index).padStart(2, "0")}@example.com`,
        });
      }

      const filteredPath = `/admin/users?q=${encodeURIComponent(prefix)}`;
      await page.goto(filteredPath);
      await expect(userRows(page)).toHaveCount(20);
      await expect(
        page.getByText("共 22 位用户，当前显示第 1-20 位"),
      ).toBeVisible();
      const pagination = page.getByRole("navigation", { name: "分页" });
      await expect(pagination).toContainText("第 1 / 2 页");
      await expect(
        pagination.getByRole("button", { name: "上一页" }),
      ).toBeDisabled();

      await pagination.getByRole("link", { name: "下一页" }).click();
      await expect(page).toHaveURL(/page=2/);
      const page2Url = new URL(page.url());
      expect(page2Url.searchParams.get("q")).toBe(prefix);
      await expect(userRows(page)).toHaveCount(2);
      await expect(
        page.getByText("共 22 位用户，当前显示第 21-22 位"),
      ).toBeVisible();
      await expect(pagination).toContainText("第 2 / 2 页");

      await page.goto(`${filteredPath}&page=99`);
      await expect(userRows(page)).toHaveCount(2);
      await expect(pagination).toContainText("第 2 / 2 页");
    } finally {
      for (const id of userIds) {
        await deleteTestUser(sql, id);
      }
      await deleteTestUser(sql, adminUserId);
    }
  });

  test("匿名与普通用户无法访问后台用户列表，响应不泄露用户 PII", async ({
    browser,
  }) => {
    const sql = getSql();
    const stamp = uniqueSuffix();
    const customerId = `e2e-m508-pii-${stamp}`;
    const customerName = `敏感用户${stamp}`;
    const customerEmail = uniqueEmail("pii-customer");

    const anonContext = await browser.newContext();
    const anonPage = await anonContext.newPage();
    const userContext = await browser.newContext();
    const userPage = await userContext.newPage();
    const normalEmail = uniqueEmail("pii-normal");
    let normalUserId = "";

    try {
      await insertCustomerUser(sql, {
        id: customerId,
        name: customerName,
        email: customerEmail,
      });

      await anonPage.goto("/admin/users");
      await expect(anonPage).toHaveURL(/\/login/);
      expect(new URL(anonPage.url()).pathname).toBe("/login");
      await expect(
        anonPage.getByRole("heading", { level: 1, name: "登录账号" }),
      ).toBeVisible();
      const anonContent = await anonPage.content();
      expect(anonContent).not.toContain(customerEmail);
      expect(anonContent).not.toContain(customerName);
      await expect(
        anonPage.getByRole("heading", { level: 1, name: "用户列表" }),
      ).toHaveCount(0);

      await registerViaUi(userPage, {
        nickname: "普通权限测试员",
        email: normalEmail,
      });
      normalUserId = await getUserIdByEmail(sql, normalEmail);

      await userPage.goto("/admin/users");
      await expect(userPage).toHaveURL(`${BASE_URL}/`);
      const userContent = await userPage.content();
      expect(userContent).not.toContain(customerEmail);
      expect(userContent).not.toContain(customerName);
      await expect(
        userPage.getByRole("heading", { level: 1, name: "用户列表" }),
      ).toHaveCount(0);
    } finally {
      await deleteTestUser(sql, customerId);
      await deleteTestUser(sql, normalUserId);
      await anonContext.close();
      await userContext.close();
    }
  });
});
