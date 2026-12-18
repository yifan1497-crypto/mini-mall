import { expect, test, type Page } from "@playwright/test";
import { CHECKOUT_NOTICES } from "../../lib/checkout-validation";
import {
  getProductBySlug,
  getSql,
  getUserIdByEmail,
  insertCartItem,
} from "../support/e2e-db";

const BASE_URL = "http://localhost:3000";
const PASSWORD = "password123";
const SLUG = "ethiopia-yirgacheffe-washed";
const PRODUCT_NAME = "埃塞俄比亚 耶加雪菲 水洗";
const ADD_FORM_BUTTON = 'form:has(input[name="slug"]) button[type="submit"]';

function uniqueEmail(label: string): string {
  return `e2e-m301-${label}-${Date.now()}-${Math.random()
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

async function addToCart(page: Page, quantity: number) {
  await page.goto(`/products/${SLUG}`);
  await waitForReact(page, ADD_FORM_BUTTON);
  await page.getByLabel("数量").selectOption(String(quantity));
  await Promise.all([
    page.waitForResponse(
      (response) =>
        response.request().method() === "POST" &&
        response.url().includes(`/products/${SLUG}`),
    ),
    page.locator(ADD_FORM_BUTTON).click(),
  ]);
  await expect(page.getByRole("status")).toContainText("已加入购物车");
}

async function submitCheckoutForm(page: Page) {
  await Promise.all([
    page.waitForResponse(
      (response) =>
        response.request().method() === "POST" &&
        response.url().includes("/checkout"),
    ),
    page.getByRole("button", { name: "提交订单" }).click(),
  ]);
}

test.describe("结算与模拟支付（M3-01~M3-02）", () => {
  test.describe.configure({ timeout: 90_000 });

  test("未登录访问结算跳转登录并记录 next", async ({ page }) => {
    await page.goto("/checkout");
    await page.waitForURL(/\/login\?next=/);
    const url = new URL(page.url());
    expect(url.pathname).toBe("/login");
    expect(url.searchParams.get("next")).toBe("/checkout");
    await expect(
      page.getByRole("heading", { level: 1, name: "登录账号" }),
    ).toBeVisible();
  });

  test("空购物车不能进入结算，退回购物车并给出提示", async ({ page }) => {
    const email = uniqueEmail("empty");
    await registerViaUi(page, { nickname: "空车结算测试员", email });

    await page.goto("/checkout");
    await expect(page).toHaveURL(`${BASE_URL}/cart?notice=empty`);
    await expect(page.locator('main p[role="alert"]')).toHaveText(
      CHECKOUT_NOTICES.empty,
    );
    await expect(page.getByText("购物车还是空的")).toBeVisible();
    await expect(page.getByRole("link", { name: "去逛逛" })).toBeVisible();
    await expect(page.getByRole("heading", { name: "收货信息" })).toHaveCount(
      0,
    );
  });

  test("结算摘要、字段级校验、模拟支付确认与响应式布局", async ({
    page,
  }) => {
    const email = uniqueEmail("form");
    await registerViaUi(page, { nickname: "结算表单测试员", email });
    await addToCart(page, 2);

    await page.goto("/checkout");
    await expect(
      page.getByRole("heading", { level: 1, name: "结算" }),
    ).toBeVisible();

    // 商品摘要与金额（2 × ¥58.00 = ¥116.00，包邮、无税）。
    const summary = page
      .getByRole("heading", { name: "订单摘要" })
      .locator("../..");
    await expect(summary).toContainText(PRODUCT_NAME);
    await expect(summary).toContainText("200g × 2");
    await expect(summary).toContainText("¥116.00");
    await expect(summary).toContainText("2 件");
    await expect(summary).toContainText("包邮");
    await expect(summary).toContainText("无税");

    // 空表单提交：三个字段分别显示错误，页面停留且不打开确认框。
    await waitForReact(
      page,
      'form[aria-label="收货信息表单"] button[type="submit"]',
    );
    await submitCheckoutForm(page);
    await expect(page).toHaveURL(`${BASE_URL}/checkout`);
    await expect(page.locator("#checkout-name-error")).toHaveText(
      "请填写收货人姓名。",
    );
    await expect(page.locator("#checkout-phone-error")).toHaveText(
      "请填写手机号。",
    );
    await expect(page.locator("#checkout-address-error")).toHaveText(
      "请填写收货地址。",
    );
    await expect(page.getByRole("alertdialog")).toHaveCount(0);

    // 格式与长度非法：逐字段提示，保留已填写内容。
    await page.getByLabel("收货人姓名").fill(" a ");
    await page.getByLabel("手机号").fill("1380013800a");
    await page.getByLabel("收货地址").fill("短");
    await submitCheckoutForm(page);
    await expect(page.locator("#checkout-name-error")).toHaveText(
      "姓名需为 2~30 个字符。",
    );
    await expect(page.locator("#checkout-phone-error")).toHaveText(
      "手机号需为 11 位数字。",
    );
    await expect(page.locator("#checkout-address-error")).toHaveText(
      "地址需为 5~200 个字符。",
    );
    await expect(page.getByLabel("收货人姓名")).toHaveValue("a");
    await expect(page.getByLabel("手机号")).toHaveValue("1380013800a");
    await expect(page.getByLabel("收货地址")).toHaveValue("短");

    // 合法信息：点击提交订单后打开模拟支付确认框并显示应付金额。
    await page.getByLabel("收货人姓名").fill("张三");
    await page.getByLabel("手机号").fill("13800138000");
    await page
      .getByLabel("收货地址")
      .fill("云南省保山市隆阳区某路 1 号");

    // 人为延迟 Server Action 响应，验证提交中/支付中按钮禁用状态。
    await page.route("**/checkout", async (route) => {
      if (route.request().method() === "POST") {
        await new Promise((resolve) => setTimeout(resolve, 600));
      }
      await route.continue();
    });

    await page.getByRole("button", { name: "提交订单" }).click();
    await expect(page.getByRole("button", { name: "提交中…" })).toBeDisabled();
    await expect(page.getByRole("alertdialog")).toBeVisible();
    await expect(page.locator("#checkout-name-error")).toHaveCount(0);
    await expect(page.locator("#checkout-phone-error")).toHaveCount(0);
    await expect(page.locator("#checkout-address-error")).toHaveCount(0);
    await expect(
      page.getByRole("heading", { name: "模拟支付确认" }),
    ).toBeVisible();
    await expect(page.getByRole("alertdialog")).toContainText("应付金额");
    await expect(page.getByRole("alertdialog")).toContainText("¥116.00");
    await expect(page).toHaveURL(`${BASE_URL}/checkout`);

    // 取消：关闭确认框，不做任何确认提交，输入内容保留。
    await page.getByRole("button", { name: "取消" }).click();
    await expect(page.getByRole("alertdialog")).toBeHidden();
    await expect(page.getByRole("status")).toHaveCount(0);
    await expect(page.getByLabel("收货人姓名")).toHaveValue("张三");
    await expect(page).toHaveURL(`${BASE_URL}/checkout`);

    // 再次提交订单，篡改隐藏幂等键后确认：确认中按钮禁用，服务端拒绝且不创建订单。
    await page.getByRole("button", { name: "提交订单" }).click();
    await expect(page.getByRole("alertdialog")).toBeVisible();
    await page.locator('input[name="idempotencyKey"]').evaluate((element) => {
      (element as HTMLInputElement).value = "tampered-key";
    });
    await page.getByRole("button", { name: "确认支付" }).click();
    await expect(page.getByRole("button", { name: "支付中…" })).toBeDisabled();
    await expect(page.getByRole("button", { name: "取消" })).toBeDisabled();
    await expect(page.getByRole("alertdialog")).toContainText("支付请求无效");
    await expect(page.getByRole("alertdialog")).toBeVisible();
    await expect(page.getByRole("status")).toHaveCount(0);
    await page.getByRole("button", { name: "取消" }).click();
    await expect(page.getByRole("alertdialog")).toBeHidden();
    await expect(page).toHaveURL(`${BASE_URL}/checkout`);

    await page.unroute("**/checkout");

    // 360/768/1024/1440 宽度无横向溢出，表单与摘要均可见。
    for (const width of [360, 768, 1024, 1440]) {
      await page.setViewportSize({ width, height: 900 });
      const overflow = await page.evaluate(
        () =>
          document.documentElement.scrollWidth >
          document.documentElement.clientWidth,
      );
      expect(overflow, `${width}px 出现横向溢出`).toBe(false);
      await expect(page.getByRole("heading", { name: "收货信息" })).toBeVisible();
      await expect(page.getByRole("heading", { name: "订单摘要" })).toBeVisible();
    }
  });

  test("取消模拟支付后订单数、库存与购物车均不变", async ({ page }) => {
    const email = uniqueEmail("cancel");
    await registerViaUi(page, { nickname: "取消支付测试员", email });
    await addToCart(page, 2);

    const sql = getSql();
    const userId = await getUserIdByEmail(sql, email);

    const readState = async () => {
      const orders = (await sql`
        SELECT count(*)::int AS count FROM "Order" WHERE "userId" = ${userId}
      `) as Array<{ count: number }>;
      const products = (await sql`
        SELECT stock FROM "Product" WHERE slug = ${SLUG} LIMIT 1
      `) as Array<{ stock: number }>;
      const carts = (await sql`
        SELECT quantity FROM "CartItem" WHERE "userId" = ${userId} ORDER BY "createdAt"
      `) as Array<{ quantity: number }>;
      return {
        orders: orders[0].count,
        stock: products[0].stock,
        quantities: carts.map((item) => item.quantity),
      };
    };

    const before = await readState();
    expect(before.orders).toBe(0);
    expect(before.quantities).toEqual([2]);

    await page.goto("/checkout");
    await waitForReact(
      page,
      'form[aria-label="收货信息表单"] button[type="submit"]',
    );
    await page.getByLabel("收货人姓名").fill("李四");
    await page.getByLabel("手机号").fill("13900139000");
    await page
      .getByLabel("收货地址")
      .fill("云南省保山市隆阳区某路 2 号");

    await submitCheckoutForm(page);
    await expect(page.getByRole("alertdialog")).toBeVisible();
    await expect(page.getByRole("alertdialog")).toContainText("¥116.00");

    await page.getByRole("button", { name: "取消" }).click();
    await expect(page.getByRole("alertdialog")).toBeHidden();
    await expect(page.getByRole("status")).toHaveCount(0);

    // 订单数、库存、购物车数量与取消前完全一致。
    expect(await readState()).toEqual(before);

    await page.goto("/cart");
    await expect(page.getByRole("listitem")).toHaveCount(1);
    await expect(page.getByLabel(`${PRODUCT_NAME} 当前数量`)).toHaveText("2");
    await expect(page.getByText("¥116.00").first()).toBeVisible();
  });

  test("购物车含库存不足商品时直接访问结算被退回购物车并提示", async ({
    page,
  }) => {
    const email = uniqueEmail("unavailable");
    await registerViaUi(page, { nickname: "不可购买结算测试员", email });

    const sql = getSql();
    const userId = await getUserIdByEmail(sql, email);
    const product = await getProductBySlug(sql, "ethiopia-guji-natural");
    await insertCartItem(sql, {
      userId,
      productId: product.id,
      quantity: product.stock + 1,
    });

    try {
      await page.goto("/checkout");
      await expect(page).toHaveURL(`${BASE_URL}/cart?notice=unavailable`);
      await expect(page.getByText(CHECKOUT_NOTICES.unavailable)).toBeVisible();
      await expect(
        page.getByText(`库存仅剩 ${product.stock} 件`),
      ).toBeVisible();
      await expect(page.getByRole("heading", { name: "收货信息" })).toHaveCount(
        0,
      );
    } finally {
      await sql`DELETE FROM "CartItem" WHERE "userId" = ${userId}`;
    }
  });
});
