import { expect, test, type Page } from "@playwright/test";
import {
  getProductBySlug,
  getSql,
  getUserIdByEmail,
  insertCartItem,
} from "../support/e2e-db";

const BASE_URL = "http://localhost:3000";
const PASSWORD = "password123";
const ADD_FORM_BUTTON = 'form:has(input[name="slug"]) button[type="submit"]';
const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function uniqueEmail(label: string): string {
  return `e2e-m303-${label}-${Date.now()}-${Math.random()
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

async function addToCart(
  page: Page,
  slug: string,
  quantity: number,
) {
  await page.goto(`/products/${slug}`);
  await waitForReact(page, ADD_FORM_BUTTON);
  await page.getByLabel("数量").selectOption(String(quantity));
  await Promise.all([
    page.waitForResponse(
      (response) =>
        response.request().method() === "POST" &&
        response.url().includes(`/products/${slug}`),
    ),
    page.locator(ADD_FORM_BUTTON).click(),
  ]);
  await expect(page.getByRole("status")).toContainText("已加入购物车");
}

async function fillShippingForm(
  page: Page,
  input: { name: string; phone: string; address: string },
) {
  await waitForReact(
    page,
    'form[aria-label="收货信息表单"] button[type="submit"]',
  );
  await page.getByLabel("收货人姓名").fill(input.name);
  await page.getByLabel("手机号").fill(input.phone);
  await page.getByLabel("收货地址").fill(input.address);
}

async function openConfirmDialog(page: Page) {
  await Promise.all([
    page.waitForResponse(
      (response) =>
        response.request().method() === "POST" &&
        response.url().includes("/checkout"),
    ),
    page.getByRole("button", { name: "提交订单" }).click(),
  ]);
  await expect(page.getByRole("alertdialog")).toBeVisible();
}

async function confirmPayment(page: Page) {
  await Promise.all([
    page.waitForResponse(
      (response) =>
        response.request().method() === "POST" &&
        response.url().includes("/checkout"),
    ),
    page.getByRole("button", { name: "确认支付" }).click(),
  ]);
}

async function restoreProductStock(
  sql: ReturnType<typeof getSql>,
  slug: string,
  stock: number,
) {
  await sql`
    UPDATE "Product" SET stock = ${stock}, "updatedAt" = NOW() WHERE slug = ${slug}
  `;
}

async function cleanupUserOrders(
  sql: ReturnType<typeof getSql>,
  userId: string,
) {
  await sql`DELETE FROM "Order" WHERE "userId" = ${userId}`;
  await sql`DELETE FROM "CartItem" WHERE "userId" = ${userId}`;
}

test.describe("订单创建事务（M3-03）", () => {
  test.describe.configure({ timeout: 90_000 });

  test("确认支付成功创建唯一订单、扣减库存、清空购物车", async ({ page }) => {
    const slug = "yunnan-lincang-washed";
    const productName = "云南 临沧 水洗";
    const email = uniqueEmail("success");

    await registerViaUi(page, { nickname: "下单测试员", email });
    await addToCart(page, slug, 2);

    const sql = getSql();
    const userId = await getUserIdByEmail(sql, email);
    const productBefore = await getProductBySlug(sql, slug);
    const stockBefore = productBefore.stock;

    try {
      await page.goto("/checkout");
      await fillShippingForm(page, {
        name: "张三",
        phone: "13800138000",
        address: "云南省保山市隆阳区某路 1 号",
      });
      await openConfirmDialog(page);
      await expect(page.getByRole("alertdialog")).toContainText("¥236.00");

      const hiddenKey = await page
        .locator('input[name="idempotencyKey"]')
        .inputValue();
      expect(hiddenKey).toMatch(UUID_PATTERN);

      await confirmPayment(page);
      await expect(page).toHaveURL(
        new RegExp(`${BASE_URL}/orders/[^/]+/success$`),
        { timeout: 20000 },
      );
      await expect(
        page.getByRole("heading", { level: 1, name: "下单成功" }),
      ).toBeVisible();
      const orderNo = (await page.getByTestId("order-number").innerText()).trim();
      expect(orderNo).toMatch(/MM\d{8}\d{4,}/);
      await expect(page.getByText("待发货").first()).toBeVisible();
      await expect(page.getByTestId("cart-badge")).toHaveText("0");
      const orderIdFromUrl = new URL(page.url()).pathname.split("/")[2];

      const orders = (await sql`
        SELECT id, "orderNo", status, "recipientName", "recipientPhone", address,
               "subtotalCents", "shippingCents", "taxCents", "totalCents",
               "paymentMethod", "idempotencyKey"
        FROM "Order" WHERE "userId" = ${userId}
      `) as Array<{
        id: string;
        orderNo: string;
        status: string;
        recipientName: string;
        recipientPhone: string;
        address: string;
        subtotalCents: number;
        shippingCents: number;
        taxCents: number;
        totalCents: number;
        paymentMethod: string;
        idempotencyKey: string;
      }>;
      expect(orders).toHaveLength(1);
      const order = orders[0];
      expect(order.id).toBe(orderIdFromUrl);
      expect(order.orderNo).toBe(orderNo);
      expect(order.status).toBe("PENDING_SHIPMENT");
      expect(order.recipientName).toBe("张三");
      expect(order.recipientPhone).toBe("13800138000");
      expect(order.address).toBe("云南省保山市隆阳区某路 1 号");
      expect(order.subtotalCents).toBe(23600);
      expect(order.shippingCents).toBe(0);
      expect(order.taxCents).toBe(0);
      expect(order.totalCents).toBe(23600);
      expect(order.paymentMethod).toBe("MOCK");
      expect(order.idempotencyKey).toBe(hiddenKey);

      const items = (await sql`
        SELECT "productName", "productSpec", "unitPriceCents", quantity,
               "lineTotalCents", "imageUrl"
        FROM "OrderItem" WHERE "orderId" = ${order.id}
      `) as Array<{
        productName: string;
        productSpec: string;
        unitPriceCents: number;
        quantity: number;
        lineTotalCents: number;
        imageUrl: string;
      }>;
      expect(items).toEqual([
        {
          productName,
          productSpec: "200g",
          unitPriceCents: 11800,
          quantity: 2,
          lineTotalCents: 23600,
          imageUrl: `/images/products/${slug}.webp`,
        },
      ]);

      const after = await getProductBySlug(sql, slug);
      expect(after.stock).toBe(stockBefore - 2);
      const cartCount = (await sql`
        SELECT count(*)::int AS count FROM "CartItem" WHERE "userId" = ${userId}
      `) as Array<{ count: number }>;
      expect(cartCount[0].count).toBe(0);

      // 购物车页面读取实时数据，显示空购物车。
      await page.goto("/cart");
      await expect(page.getByText("购物车还是空的")).toBeVisible();
      await expect(page.getByTestId("cart-badge")).toHaveText("0");
    } finally {
      await cleanupUserOrders(sql, userId);
      await restoreProductStock(sql, slug, stockBefore);
    }
  });

  test("确认支付时库存不足：返回购物车指出问题商品，不产生订单或部分扣减", async ({
    page,
  }) => {
    const slug = "colombia-cauca-washed";
    const email = uniqueEmail("stock");

    await registerViaUi(page, { nickname: "库存不足下单测试员", email });

    const sql = getSql();
    const userId = await getUserIdByEmail(sql, email);
    const product = await getProductBySlug(sql, slug);
    const stockBefore = product.stock;
    await insertCartItem(sql, {
      userId,
      productId: product.id,
      quantity: 2,
    });

    try {
      await page.goto("/checkout");
      await fillShippingForm(page, {
        name: "李四",
        phone: "13900139000",
        address: "云南省保山市隆阳区某路 2 号",
      });
      await openConfirmDialog(page);
      await expect(page.getByRole("alertdialog")).toContainText("¥196.00");

      // 在确认支付前把库存降到 1，模拟并发抢购导致库存不足。
      await sql`
        UPDATE "Product" SET stock = 1, "updatedAt" = NOW() WHERE slug = ${slug}
      `;

      await confirmPayment(page);
      await expect(page).toHaveURL(`${BASE_URL}/cart?notice=unavailable`, {
        timeout: 15000,
      });
      await expect(
        page.getByText(/无法进入结算：购物车中有商品库存不足/),
      ).toBeVisible();
      await expect(page.getByText("库存仅剩 1 件")).toBeVisible();

      const orders = (await sql`
        SELECT count(*)::int AS count FROM "Order" WHERE "userId" = ${userId}
      `) as Array<{ count: number }>;
      expect(orders[0].count).toBe(0);
      const after = await getProductBySlug(sql, slug);
      expect(after.stock).toBe(1);
      const cart = (await sql`
        SELECT quantity FROM "CartItem" WHERE "userId" = ${userId}
      `) as Array<{ quantity: number }>;
      expect(cart).toEqual([{ quantity: 2 }]);
    } finally {
      await cleanupUserOrders(sql, userId);
      await restoreProductStock(sql, slug, stockBefore);
    }
  });

  test("重复提交同一幂等键只生成一单，库存只扣一次", async ({ page }) => {
    const slug = "guatemala-huehuetenango-honey";
    const email = uniqueEmail("idem");

    await registerViaUi(page, { nickname: "重复提交测试员", email });
    await addToCart(page, slug, 1);

    const sql = getSql();
    const userId = await getUserIdByEmail(sql, email);
    const product = await getProductBySlug(sql, slug);
    const stockBefore = product.stock;

    try {
      await page.goto("/checkout");
      await fillShippingForm(page, {
        name: "王五",
        phone: "13700137000",
        address: "云南省保山市隆阳区某路 3 号",
      });
      await openConfirmDialog(page);

      // 人为延迟确认响应，并同时触发两次表单提交（模拟重复点击）。
      await page.route("**/checkout", async (route) => {
        if (route.request().method() === "POST") {
          await new Promise((resolve) => setTimeout(resolve, 400));
        }
        await route.continue();
      });

      await page.locator("form:has(input[name='idempotencyKey'])").evaluate(
        (form) => {
          const htmlForm = form as HTMLFormElement;
          htmlForm.requestSubmit();
          htmlForm.requestSubmit();
        },
      );

      await expect(page).toHaveURL(
        new RegExp(`${BASE_URL}/orders/[^/]+/success$`),
        { timeout: 25000 },
      );
      await expect(
        page.getByRole("heading", { level: 1, name: "下单成功" }),
      ).toBeVisible();
      await page.unroute("**/checkout");

      const orders = (await sql`
        SELECT id FROM "Order" WHERE "userId" = ${userId}
      `) as Array<{ id: string }>;
      expect(orders).toHaveLength(1);

      const after = await getProductBySlug(sql, slug);
      expect(after.stock).toBe(stockBefore - 1);
      const cartCount = (await sql`
        SELECT count(*)::int AS count FROM "CartItem" WHERE "userId" = ${userId}
      `) as Array<{ count: number }>;
      expect(cartCount[0].count).toBe(0);

      // 购物车页面读取实时数据，显示空购物车。
      await page.goto("/cart");
      await expect(page.getByText("购物车还是空的")).toBeVisible();
      await expect(page.getByTestId("cart-badge")).toHaveText("0");
    } finally {
      await cleanupUserOrders(sql, userId);
      await restoreProductStock(sql, slug, stockBefore);
    }
  });
});
