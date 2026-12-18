import { randomUUID } from "node:crypto";
import { expect, test, type Page } from "@playwright/test";
import { getProductBySlug, getSql, getUserIdByEmail } from "../support/e2e-db";

const BASE_URL = "http://localhost:3000";
const PASSWORD = "password123";
const PRODUCT_SLUG = "ethiopia-yirgacheffe-washed";

function uniqueEmail(label: string): string {
  return `e2e-m305-${label}-${Date.now()}-${Math.random()
    .toString(36)
    .slice(2, 8)}@example.com`;
}

function uniqueOrderNo(index: number): string {
  const seq = 1000 + Math.floor(Math.random() * 8000);
  return `MM20991218${String(seq + index).padStart(4, "0")}`;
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

async function insertOrderWithItem(
  sql: ReturnType<typeof getSql>,
  input: {
    orderId: string;
    orderNo: string;
    userId: string;
    productId: string;
    recipientName: string;
    recipientPhone: string;
    address: string;
    productName: string;
    unitPriceCents: number;
    quantity: number;
    hoursAgo: number;
  },
) {
  const lineTotalCents = input.unitPriceCents * input.quantity;
  await sql`
    INSERT INTO "Order" (
      id, "orderNo", "userId", status, "recipientName", "recipientPhone",
      address, "subtotalCents", "shippingCents", "taxCents", "totalCents",
      "paymentMethod", "idempotencyKey", "createdAt", "updatedAt"
    )
    VALUES (
      ${input.orderId}, ${input.orderNo}, ${input.userId},
      ${"PENDING_SHIPMENT"}::"OrderStatus",
      ${input.recipientName}, ${input.recipientPhone}, ${input.address},
      ${lineTotalCents}, 0, 0, ${lineTotalCents}, ${"MOCK"},
      ${randomUUID()},
      NOW() - (${input.hoursAgo} || ' hours')::interval,
      NOW()
    )
  `;
  await sql`
    INSERT INTO "OrderItem" (
      id, "orderId", "productId", "productName", "productSpec",
      "unitPriceCents", "imageUrl", quantity, "lineTotalCents"
    )
    VALUES (
      ${randomUUID()}, ${input.orderId}, ${input.productId},
      ${input.productName}, ${"200g"}, ${input.unitPriceCents},
      ${"/images/products/yunnan-baoshan-honey.webp"},
      ${input.quantity}, ${lineTotalCents}
    )
  `;
}

async function deleteUserOrders(
  sql: ReturnType<typeof getSql>,
  userId: string,
) {
  await sql`DELETE FROM "Order" WHERE "userId" = ${userId}`;
}

test.describe("我的订单列表与详情（M3-05）", () => {
  test.describe.configure({ timeout: 90_000 });

  test("空订单展示“暂无订单”与去逛逛入口", async ({ page }) => {
    const email = uniqueEmail("empty");
    await registerViaUi(page, { nickname: "空订单测试员", email });

    await page.goto("/orders");
    await expect(
      page.getByRole("heading", { level: 1, name: "我的订单" }),
    ).toBeVisible();
    await expect(page.getByText("暂无订单")).toBeVisible();
    await expect(page.getByRole("link", { name: "去逛逛" })).toHaveAttribute(
      "href",
      "/products",
    );
    await expect(page.getByRole("list", { name: "我的订单" })).toHaveCount(0);
  });

  test("列表按时间倒序展示，详情展示商品快照、金额、收货信息与状态", async ({
    page,
  }) => {
    const email = uniqueEmail("list");
    const address = "云南省保山市隆阳区某路 6 号";
    await registerViaUi(page, { nickname: "订单列表测试员", email });

    const sql = getSql();
    const userId = await getUserIdByEmail(sql, email);
    const product = await getProductBySlug(sql, PRODUCT_SLUG);
    const olderId = `e2e-order-older-${Date.now()}`;
    const newerId = `e2e-order-newer-${Date.now()}`;
    const olderNo = uniqueOrderNo(0);
    const newerNo = uniqueOrderNo(1);

    await insertOrderWithItem(sql, {
      orderId: olderId,
      orderNo: olderNo,
      userId,
      productId: product.id,
      recipientName: "列表测试收货人",
      recipientPhone: "13800138000",
      address,
      productName: "快照咖啡·旧",
      unitPriceCents: 4900,
      quantity: 1,
      hoursAgo: 2,
    });
    await insertOrderWithItem(sql, {
      orderId: newerId,
      orderNo: newerNo,
      userId,
      productId: product.id,
      recipientName: "列表测试收货人",
      recipientPhone: "13800138000",
      address,
      productName: "快照咖啡·新",
      unitPriceCents: 7800,
      quantity: 2,
      hoursAgo: 0,
    });

    try {
      await page.goto("/orders");
      const orderList = page.getByRole("list", { name: "我的订单" });
      await expect(orderList.getByRole("listitem")).toHaveCount(2);

      const labels = await orderList
        .locator("article")
        .evaluateAll((elements) =>
          elements.map((element) => element.getAttribute("aria-label")),
        );
      expect(labels).toEqual([`订单 ${newerNo}`, `订单 ${olderNo}`]);

      const newerArticle = page.getByRole("article", {
        name: `订单 ${newerNo}`,
      });
      await expect(newerArticle.getByText("待发货")).toBeVisible();
      await expect(newerArticle.getByText("快照咖啡·新")).toBeVisible();
      await expect(
        newerArticle.getByAltText("快照咖啡·新 咖啡豆主图"),
      ).toBeVisible();
      await expect(newerArticle).toContainText("¥156.00");
      await expect(newerArticle).toContainText("共 2 件商品");
      await expect(
        page.getByRole("article", { name: `订单 ${olderNo}` }),
      ).toContainText("¥49.00");

      // 进入最新订单详情：商品信息来自订单快照而非当前商品表。
      await newerArticle.getByRole("link", { name: "查看详情" }).click();
      await expect(page).toHaveURL(`${BASE_URL}/orders/${newerId}`);
      await expect(
        page.getByRole("heading", { level: 1, name: "订单详情" }),
      ).toBeVisible();
      await expect(page.getByTestId("order-number")).toHaveText(newerNo);
      await expect(page.getByText("待发货").first()).toBeVisible();

      const items = page.getByRole("list", { name: "订单商品" });
      await expect(items).toContainText("快照咖啡·新");
      await expect(items).toContainText("200g · ¥78.00 × 2");
      await expect(items).toContainText("¥156.00");
      await expect(
        page.getByText("商品小计").locator(".."),
      ).toContainText("¥156.00");
      await expect(page.getByText("应付总额").locator("..")).toContainText(
        "¥156.00",
      );
      await expect(page.getByText("运费").locator("..")).toContainText("¥0.00");
      await expect(page.getByText("税费").locator("..")).toContainText("¥0.00");
      await expect(page.getByText("列表测试收货人")).toBeVisible();
      await expect(page.getByText("13800138000")).toBeVisible();
      await expect(page.getByText(address)).toBeVisible();
      await expect(
        page.getByText("模拟支付", { exact: true }),
      ).toBeVisible();
      await expect(page.getByText(/\d{4}-\d{2}-\d{2} \d{2}:\d{2}/)).toBeVisible();
      await expect(
        page.getByRole("link", { name: "返回我的订单" }).first(),
      ).toHaveAttribute("href", "/orders");
      // MVP 顾客端没有取消订单入口。
      await expect(page.getByRole("button", { name: /取消/ })).toHaveCount(0);
      await expect(page.getByText("取消订单")).toHaveCount(0);

      // 详情页 360/768/1024/1440 宽度无横向溢出。
      for (const width of [360, 768, 1024, 1440]) {
        await page.setViewportSize({ width, height: 900 });
        const overflow = await page.evaluate(
          () =>
            document.documentElement.scrollWidth >
            document.documentElement.clientWidth,
        );
        expect(overflow, `${width}px 出现横向溢出`).toBe(false);
      }
      await page.setViewportSize({ width: 1280, height: 900 });
    } finally {
      await deleteUserOrders(sql, userId);
    }
  });

  test("越权访问他人订单返回 404，未登录跳转登录，未知订单返回 404", async ({
    page,
    browser,
  }) => {
    const ownerEmail = uniqueEmail("owner");
    const otherEmail = uniqueEmail("other");
    const secretName = "隐私收货人";
    const secretAddress = "湖南省长沙市岳麓区保密路 88 号";

    await registerViaUi(page, { nickname: "订单所有者", email: ownerEmail });
    const sql = getSql();
    const ownerId = await getUserIdByEmail(sql, ownerEmail);
    const product = await getProductBySlug(sql, PRODUCT_SLUG);
    const orderId = `e2e-order-secret-${Date.now()}`;
    const orderNo = uniqueOrderNo(0);

    await insertOrderWithItem(sql, {
      orderId,
      orderNo,
      userId: ownerId,
      productId: product.id,
      recipientName: secretName,
      recipientPhone: "13900139000",
      address: secretAddress,
      productName: "越权测试快照",
      unitPriceCents: 8800,
      quantity: 1,
      hoursAgo: 0,
    });

    try {
      const orderPath = `/orders/${orderId}`;

      // 所有者可访问详情；不存在的订单返回 404。
      await page.goto(orderPath);
      await expect(page.getByTestId("order-number")).toHaveText(orderNo);
      const missingResponse = await page.goto(
        `${BASE_URL}/orders/does-not-exist-${Date.now()}`,
      );
      expect(missingResponse?.status()).toBe(404);

      // 未登录访问详情：跳转登录并记录 next。
      const anonContext = await browser.newContext({ baseURL: BASE_URL });
      const anonPage = await anonContext.newPage();
      await anonPage.goto(orderPath);
      await expect(anonPage).toHaveURL(/\/login\?next=/);
      expect(new URL(anonPage.url()).searchParams.get("next")).toBe(orderPath);
      await anonContext.close();

      // 其他登录用户：详情统一 404，列表也不出现他人订单。
      const otherContext = await browser.newContext({ baseURL: BASE_URL });
      const otherPage = await otherContext.newPage();
      await registerViaUi(otherPage, {
        nickname: "越权测试员",
        email: otherEmail,
      });

      const otherResponse = await otherPage.goto(orderPath);
      expect(otherResponse?.status()).toBe(404);
      await expect(otherPage.getByText("页面未找到")).toBeVisible();
      await expect(otherPage.getByTestId("order-number")).toHaveCount(0);
      await expect(otherPage.getByText(orderNo)).toHaveCount(0);
      await expect(otherPage.getByText(secretName)).toHaveCount(0);
      await expect(otherPage.getByText(secretAddress)).toHaveCount(0);

      await otherPage.goto("/orders");
      await expect(otherPage.getByText("暂无订单")).toBeVisible();
      await expect(otherPage.getByText(orderNo)).toHaveCount(0);
      await otherContext.close();
    } finally {
      await deleteUserOrders(sql, ownerId);
    }
  });
});
