import { expect, test, type Page } from "@playwright/test";
import { getProductBySlug, getSql, getUserIdByEmail } from "../support/e2e-db";

const BASE_URL = "http://localhost:3000";
const PASSWORD = "password123";
const SLUG = "guatemala-antigua-washed";
const PRODUCT_NAME = "危地马拉 安提瓜 水洗";
const ADD_FORM_BUTTON = 'form:has(input[name="slug"]) button[type="submit"]';

function uniqueEmail(label: string): string {
  return `e2e-m306-${label}-${Date.now()}-${Math.random()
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

test.describe("M3 完整下单闭环（M3-06）", () => {
  test.describe.configure({ timeout: 90_000 });

  test("注册 → 加购 → 结算 → 模拟支付 → 下单成功 → 订单详情 → 订单列表", async ({
    page,
  }) => {
    const email = uniqueEmail("flow");
    const nickname = "M3 闭环测试员";
    const address = "云南省保山市隆阳区某路 66 号";

    // 1. 注册并自动登录。
    await registerViaUi(page, { nickname, email });
    await expect(page.getByTestId("cart-badge")).toHaveText("0");

    const sql = getSql();
    const userId = await getUserIdByEmail(sql, email);
    const stockBefore = (await getProductBySlug(sql, SLUG)).stock;

    try {
      // 2. 商品详情加购 2 件。
      await page.goto(`/products/${SLUG}`);
      await waitForReact(page, ADD_FORM_BUTTON);
      await page.getByLabel("数量").selectOption("2");
      await Promise.all([
        page.waitForResponse(
          (response) =>
            response.request().method() === "POST" &&
            response.url().includes(`/products/${SLUG}`),
        ),
        page.locator(ADD_FORM_BUTTON).click(),
      ]);
      await expect(page.getByRole("status")).toHaveText(
        "已加入购物车，当前数量 2 件。",
      );
      await expect(page.getByTestId("cart-badge")).toHaveText("2");

      // 3. 进入结算，填写收货信息并打开模拟支付确认框。
      await page.goto("/checkout");
      await waitForReact(
        page,
        'form[aria-label="收货信息表单"] button[type="submit"]',
      );
      await page.getByLabel("收货人姓名").fill("闭环收货人");
      await page.getByLabel("手机号").fill("13800138000");
      await page.getByLabel("收货地址").fill(address);
      await Promise.all([
        page.waitForResponse(
          (response) =>
            response.request().method() === "POST" &&
            response.url().includes("/checkout"),
        ),
        page.getByRole("button", { name: "提交订单" }).click(),
      ]);
      const dialog = page.getByRole("alertdialog");
      await expect(dialog).toBeVisible();
      await expect(dialog).toContainText("¥98.00");

      // 4. 确认支付并进入下单成功页。
      await Promise.all([
        page.waitForResponse(
          (response) =>
            response.request().method() === "POST" &&
            response.url().includes("/checkout"),
        ),
        page.getByRole("button", { name: "确认支付" }).click(),
      ]);
      await expect(page).toHaveURL(
        new RegExp(`${BASE_URL}/orders/[^/]+/success$`),
        { timeout: 20000 },
      );
      await expect(
        page.getByRole("heading", { level: 1, name: "下单成功" }),
      ).toBeVisible();
      const orderNo = (
        await page.getByTestId("order-number").innerText()
      ).trim();
      const orderId = new URL(page.url()).pathname.split("/")[2];
      expect(orderNo).toMatch(/MM\d{8}\d{4,}/);

      const items = page.getByRole("list", { name: "订单商品" });
      await expect(items).toContainText(PRODUCT_NAME);
      await expect(items).toContainText("200g · ¥49.00 × 2");
      await expect(items).toContainText("¥98.00");
      await expect(page.getByText("闭环收货人")).toBeVisible();
      await expect(page.getByText("13800138000")).toBeVisible();
      await expect(page.getByText(address)).toBeVisible();
      await expect(page.getByText("待发货").first()).toBeVisible();
      await expect(page.getByTestId("cart-badge")).toHaveText("0");

      // 数据库落实：唯一订单、待发货、金额正确、库存减 2、购物车清空。
      const orders = (await sql`
        SELECT id, "orderNo", status, "totalCents" FROM "Order" WHERE "userId" = ${userId}
      `) as Array<{
        id: string;
        orderNo: string;
        status: string;
        totalCents: number;
      }>;
      expect(orders).toEqual([
        {
          id: orderId,
          orderNo,
          status: "PENDING_SHIPMENT",
          totalCents: 9800,
        },
      ]);
      expect((await getProductBySlug(sql, SLUG)).stock).toBe(stockBefore - 2);
      const cartCount = (await sql`
        SELECT count(*)::int AS count FROM "CartItem" WHERE "userId" = ${userId}
      `) as Array<{ count: number }>;
      expect(cartCount[0].count).toBe(0);

      // 5. 从成功页进入订单详情。
      await page.getByRole("link", { name: "查看订单" }).click();
      await expect(page).toHaveURL(`${BASE_URL}/orders/${orderId}`);
      await expect(
        page.getByRole("heading", { level: 1, name: "订单详情" }),
      ).toBeVisible();
      await expect(page.getByTestId("order-number")).toHaveText(orderNo);
      await expect(page.getByRole("list", { name: "订单商品" })).toContainText(
        PRODUCT_NAME,
      );
      await expect(
        page.getByText("应付总额").locator(".."),
      ).toContainText("¥98.00");
      await expect(
        page.getByText("模拟支付", { exact: true }),
      ).toBeVisible();
      await expect(page.getByText("闭环收货人")).toBeVisible();
      await expect(page.getByText(address)).toBeVisible();
      await expect(page.getByText("待发货").first()).toBeVisible();
      await expect(page.getByRole("button", { name: /取消/ })).toHaveCount(0);

      // 6. 我的订单列表展示该订单。
      await page.goto("/orders");
      await expect(
        page.getByRole("heading", { level: 1, name: "我的订单" }),
      ).toBeVisible();
      const orderList = page.getByRole("list", { name: "我的订单" });
      await expect(orderList.getByRole("listitem")).toHaveCount(1);
      const row = page.getByRole("article", { name: `订单 ${orderNo}` });
      await expect(row).toBeVisible();
      await expect(row).toContainText("¥98.00");
      await expect(row).toContainText("待发货");
      await expect(
        row.getByRole("link", { name: "查看详情" }),
      ).toHaveAttribute("href", `/orders/${orderId}`);
    } finally {
      await sql`DELETE FROM "Order" WHERE "userId" = ${userId}`;
      await sql`DELETE FROM "CartItem" WHERE "userId" = ${userId}`;
      await sql`
        UPDATE "Product" SET stock = ${stockBefore}, "updatedAt" = NOW() WHERE slug = ${SLUG}
      `;
    }
  });
});
