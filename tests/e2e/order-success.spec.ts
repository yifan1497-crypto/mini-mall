import { expect, test, type Page } from "@playwright/test";
import {
  getProductBySlug,
  getSql,
  getUserIdByEmail,
} from "../support/e2e-db";

const BASE_URL = "http://localhost:3000";
const PASSWORD = "password123";
const ADD_FORM_BUTTON = 'form:has(input[name="slug"]) button[type="submit"]';
const ORDER_NO_PATTERN = /MM\d{8}\d{4,}/;
const SUCCESS_URL_PATTERN = new RegExp(`${BASE_URL}/orders/[^/]+/success$`);

function uniqueEmail(label: string): string {
  return `e2e-m304-${label}-${Date.now()}-${Math.random()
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

async function addToCart(page: Page, slug: string, quantity: number) {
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

async function payAndReachSuccess(
  page: Page,
): Promise<{ orderId: string; orderNo: string; successUrl: string }> {
  await Promise.all([
    page.waitForResponse(
      (response) =>
        response.request().method() === "POST" &&
        response.url().includes("/checkout"),
    ),
    page.getByRole("button", { name: "提交订单" }).click(),
  ]);
  await expect(page.getByRole("alertdialog")).toBeVisible();
  await Promise.all([
    page.waitForResponse(
      (response) =>
        response.request().method() === "POST" &&
        response.url().includes("/checkout"),
    ),
    page.getByRole("button", { name: "确认支付" }).click(),
  ]);
  await expect(page).toHaveURL(SUCCESS_URL_PATTERN, { timeout: 20000 });
  await expect(
    page.getByRole("heading", { level: 1, name: "下单成功" }),
  ).toBeVisible();
  const successUrl = page.url();
  const orderId = new URL(successUrl).pathname.split("/")[2];
  const orderNo = (
    await page.getByTestId("order-number").innerText()
  ).trim();
  return { orderId, orderNo, successUrl };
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

test.describe("下单成功页（M3-04）", () => {
  test.describe.configure({ timeout: 90_000 });

  test("展示订单号、商品摘要、金额、收货信息与状态；刷新与后退不重复下单", async ({
    page,
  }) => {
    const slug = "ethiopia-harar-natural";
    const productName = "埃塞俄比亚 哈拉尔 日晒";
    const email = uniqueEmail("view");
    const address = "云南省保山市隆阳区某路 8 号";

    await registerViaUi(page, { nickname: "成功页测试员", email });
    await addToCart(page, slug, 2);

    const sql = getSql();
    const userId = await getUserIdByEmail(sql, email);
    const stockBefore = (await getProductBySlug(sql, slug)).stock;

    try {
      await page.goto("/checkout");
      await fillShippingForm(page, {
        name: "赵六",
        phone: "13600136000",
        address,
      });
      const { orderId, orderNo, successUrl } = await payAndReachSuccess(page);

      expect(orderNo).toMatch(ORDER_NO_PATTERN);

      // 订单号、状态、商品摘要、金额、收货信息与支付方式。
      await expect(page.getByTestId("order-number")).toHaveText(orderNo);
      await expect(page.getByText("待发货").first()).toBeVisible();
      const itemList = page.getByRole("list", { name: "订单商品" });
      await expect(itemList).toContainText(productName);
      await expect(itemList).toContainText("200g · ¥108.00 × 2");
      await expect(itemList).toContainText("¥216.00");
      await expect(
        page.getByText("商品小计").locator(".."),
      ).toContainText("¥216.00");
      await expect(page.getByText("应付总额").locator("..")).toContainText(
        "¥216.00",
      );
      await expect(page.getByText("运费").locator("..")).toContainText("¥0.00");
      await expect(page.getByText("税费").locator("..")).toContainText("¥0.00");
      await expect(page.getByText("赵六")).toBeVisible();
      await expect(page.getByText("13600136000")).toBeVisible();
      await expect(page.getByText(address)).toBeVisible();
      await expect(
        page.getByText("模拟支付", { exact: true }),
      ).toBeVisible();
      await expect(page.getByText(/\d{4}-\d{2}-\d{2} \d{2}:\d{2}/)).toBeVisible();
      await expect(page.getByRole("link", { name: "查看订单" })).toHaveAttribute(
        "href",
        `/orders/${orderId}`,
      );
      await expect(
        page.getByRole("link", { name: "继续逛逛" }),
      ).toHaveAttribute("href", "/products");
      await expect(page.getByTestId("cart-badge")).toHaveText("0");

      const readState = async () => {
        const orders = (await sql`
          SELECT id, "orderNo", status FROM "Order" WHERE "userId" = ${userId}
        `) as Array<{ id: string; orderNo: string; status: string }>;
        const product = await getProductBySlug(sql, slug);
        return {
          orders,
          stock: product.stock,
        };
      };

      const afterOrder = await readState();
      expect(afterOrder.orders).toEqual([
        { id: orderId, orderNo, status: "PENDING_SHIPMENT" },
      ]);
      expect(afterOrder.stock).toBe(stockBefore - 2);

      // 360/768/1024/1440 宽度无横向溢出。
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

      // 刷新成功页：只读查询，不生成第二单、库存不变。
      await page.reload();
      await expect(page).toHaveURL(successUrl);
      await expect(page.getByTestId("order-number")).toHaveText(orderNo);
      await expect(page.getByText("待发货").first()).toBeVisible();
      expect(await readState()).toEqual(afterOrder);

      // 浏览器后退：不会触发下单；返回历史后再次回到成功页仍显示同一订单。
      await page.goBack();
      await expect(page).not.toHaveURL(successUrl, { timeout: 15000 });
      expect(await readState()).toEqual(afterOrder);
      await page.goto(successUrl);
      await expect(page.getByTestId("order-number")).toHaveText(orderNo);
      expect(await readState()).toEqual(afterOrder);
    } finally {
      await cleanupUserOrders(sql, userId);
      await restoreProductStock(sql, slug, stockBefore);
    }
  });

  test("直接访问他人订单成功页返回 404，未登录访问跳转登录", async ({
    page,
    browser,
  }) => {
    const slug = "colombia-huila-washed";
    const ownerEmail = uniqueEmail("owner");
    const otherEmail = uniqueEmail("other");
    const secretName = "隐私收货人";
    const secretAddress = "湖南省长沙市岳麓区保密路 99 号";

    await registerViaUi(page, { nickname: "订单所有者", email: ownerEmail });
    await addToCart(page, slug, 1);

    const sql = getSql();
    const ownerId = await getUserIdByEmail(sql, ownerEmail);
    const stockBefore = (await getProductBySlug(sql, slug)).stock;
    let successUrl = "";
    let orderNo = "";

    try {
      await page.goto("/checkout");
      await fillShippingForm(page, {
        name: secretName,
        phone: "13500135000",
        address: secretAddress,
      });
      const reached = await payAndReachSuccess(page);
      successUrl = reached.successUrl;
      orderNo = reached.orderNo;

      // 未登录访问成功页：跳转登录并记录 next。
      const anonContext = await browser.newContext({ baseURL: BASE_URL });
      const anonPage = await anonContext.newPage();
      await anonPage.goto(successUrl);
      await expect(anonPage).toHaveURL(/\/login\?next=/);
      expect(new URL(anonPage.url()).searchParams.get("next")).toBe(
        new URL(successUrl).pathname,
      );
      await anonContext.close();

      // 另一个登录用户直接访问他人成功页：统一 404，不泄露订单或收货信息。
      const otherContext = await browser.newContext({ baseURL: BASE_URL });
      const otherPage = await otherContext.newPage();
      await registerViaUi(otherPage, {
        nickname: "越权访问测试员",
        email: otherEmail,
      });

      const response = await otherPage.goto(successUrl);
      expect(response?.status()).toBe(404);
      await expect(otherPage.getByText("页面未找到")).toBeVisible();
      await expect(otherPage.getByTestId("order-number")).toHaveCount(0);
      await expect(otherPage.getByText(orderNo)).toHaveCount(0);
      await expect(otherPage.getByText(secretName)).toHaveCount(0);
      await expect(otherPage.getByText(secretAddress)).toHaveCount(0);
      await otherContext.close();
    } finally {
      await cleanupUserOrders(sql, ownerId);
      await restoreProductStock(sql, slug, stockBefore);
    }
  });
});
