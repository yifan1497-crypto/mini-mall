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

function uniqueEmail(label: string): string {
  return `e2e-m204-${label}-${Date.now()}-${Math.random()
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

async function submitAndWait(page: Page, locator: ReturnType<Page["locator"]>) {
  await Promise.all([
    page.waitForResponse(
      (response) =>
        response.request().method() === "POST" &&
        response.url().includes("/cart"),
    ),
    locator.click(),
  ]);
}

async function expectNoHorizontalOverflow(page: Page) {
  const overflows = await page.evaluate(
    () =>
      document.documentElement.scrollWidth >
      document.documentElement.clientWidth,
  );
  expect(overflows).toBe(false);
}

test.describe("购物车页面与角标（M2-04）", () => {
  test.describe.configure({ timeout: 60_000 });

  test("空购物车显示空状态、去逛逛入口与 0 件角标", async ({ page }) => {
    const email = uniqueEmail("empty");
    await registerViaUi(page, { nickname: "空购物车测试员", email });

    await expect(page.getByTestId("cart-badge")).toHaveText("0");

    await page.goto("/cart");
    await expect(
      page.getByRole("heading", { level: 1, name: "购物车" }),
    ).toBeVisible();
    await expect(page.getByText("购物车还是空的")).toBeVisible();

    const browseLink = page.getByRole("link", { name: "去逛逛" });
    await expect(browseLink).toHaveAttribute("href", "/products");

    await expect(page.getByRole("button", { name: "去结算" })).toHaveCount(0);
    await expect(page.getByRole("button", { name: "清空购物车" })).toHaveCount(
      0,
    );
    await expect(page.getByTestId("cart-badge")).toHaveText("0");
  });

  test("列表展示、数量加减、删除、清空二次确认与响应式", async ({
    page,
  }) => {
    const email = uniqueEmail("flow");
    await registerViaUi(page, { nickname: "购物车页面测试员", email });

    await addToCart(page, "ethiopia-yirgacheffe-washed", 2);
    await expect(page.getByTestId("cart-badge")).toHaveText("2");

    await page.goto("/cart");
    await expect(
      page.getByRole("heading", { level: 1, name: "购物车" }),
    ).toBeVisible();

    const firstItem = page.getByRole("listitem").filter({
      hasText: "埃塞俄比亚 耶加雪菲 水洗",
    });
    await expect(firstItem).toBeVisible();
    await expect(firstItem).toContainText("200g · 单价 ¥58.00");
    await expect(firstItem).toContainText("¥116.00");
    await expect(firstItem.getByAltText("埃塞俄比亚 耶加雪菲 水洗 咖啡豆主图")).toBeVisible();

    const summary = page.getByRole("heading", { name: "订单摘要" }).locator("..");
    await expect(summary).toContainText("2 件");
    await expect(summary).toContainText("¥116.00");
    await expect(summary).toContainText("包邮");
    await expect(summary).toContainText("无税");

    // 数量加减：减到 1 后减号禁用；再加回 2。
    const minus = page.getByRole("button", {
      name: "减少 埃塞俄比亚 耶加雪菲 水洗 数量",
    });
    const plus = page.getByRole("button", {
      name: "增加 埃塞俄比亚 耶加雪菲 水洗 数量",
    });

    await submitAndWait(page, minus);
    await expect(
      page.getByLabel("埃塞俄比亚 耶加雪菲 水洗 当前数量"),
    ).toHaveText("1");
    await expect(minus).toBeDisabled();
    await expect(page.getByTestId("cart-badge")).toHaveText("1");
    await expect(summary).toContainText("¥58.00");
    await expect(page.getByText("数量已更新为 1 件。")).toBeVisible();

    await submitAndWait(page, plus);
    await expect(
      page.getByLabel("埃塞俄比亚 耶加雪菲 水洗 当前数量"),
    ).toHaveText("2");
    await expect(minus).toBeEnabled();
    await expect(summary).toContainText("¥116.00");

    // 360/768/1024/1440 宽度无横向溢出。
    for (const width of [360, 768, 1024, 1440]) {
      await page.setViewportSize({ width, height: 900 });
      await expectNoHorizontalOverflow(page);
      await expect(firstItem).toBeVisible();
    }
    await page.setViewportSize({ width: 1280, height: 900 });

    // 加入第二款商品后删除单件。
    await addToCart(page, "guatemala-antigua-washed", 1);
    await expect(page.getByTestId("cart-badge")).toHaveText("3");
    await page.goto("/cart");
    await expect(page.getByRole("listitem")).toHaveCount(2);

    await submitAndWait(
      page,
      page.getByRole("button", { name: "删除 危地马拉 安提瓜 水洗" }),
    );
    await expect(page.getByRole("listitem")).toHaveCount(1);
    await expect(page.getByText("危地马拉 安提瓜 水洗")).toHaveCount(0);
    await expect(page.getByTestId("cart-badge")).toHaveText("2");

    // 清空购物车：取消不生效，确认后清空。
    await page.getByRole("button", { name: "清空购物车" }).click();
    await expect(page.getByRole("alertdialog")).toBeVisible();
    await expect(page.getByText("清空购物车？")).toBeVisible();
    await page.getByRole("button", { name: "取消" }).click();
    await expect(page.getByRole("alertdialog")).toBeHidden();
    await expect(page.getByRole("listitem")).toHaveCount(1);

    await page.getByRole("button", { name: "清空购物车" }).click();
    await submitAndWait(page, page.getByRole("button", { name: "确认清空" }));
    await expect(page.getByText("购物车还是空的")).toBeVisible();
    await expect(page.getByRole("link", { name: "去逛逛" })).toBeVisible();
    await expect(page.getByTestId("cart-badge")).toHaveText("0");
  });

  test("库存不足与售罄提示阻止结算，调整或删除后恢复", async ({ page }) => {
    const email = uniqueEmail("stock");
    await registerViaUi(page, { nickname: "库存变化测试员", email });

    const sql = getSql();
    const userId = await getUserIdByEmail(sql, email);
    const inStockProduct = await getProductBySlug(sql, "ethiopia-guji-natural");
    const soldOutProduct = await getProductBySlug(
      sql,
      "colombia-narino-natural",
    );
    const excessQuantity = inStockProduct.stock + 2;

    // 直接写入购物车，模拟“加购后库存下降”与“商品变为售罄”的边界状态。
    await insertCartItem(sql, {
      userId,
      productId: inStockProduct.id,
      quantity: excessQuantity,
    });
    await insertCartItem(sql, {
      userId,
      productId: soldOutProduct.id,
      quantity: 1,
    });

    try {
      await page.goto("/cart");
      await expect(
        page.getByText(`库存仅剩 ${inStockProduct.stock} 件`),
      ).toBeVisible();
      await expect(page.getByText("已售罄，请删除")).toBeVisible();
      await expect(
        page.getByRole("button", { name: "去结算" }),
      ).toBeDisabled();
      await expect(page.getByRole("note")).toContainText(
        "库存不足、售罄或已下架",
      );

      // 售罄商品数量控件禁用，仅可删除。
      await expect(
        page.getByRole("button", { name: "减少 哥伦比亚 娜玲珑 日晒 数量" }),
      ).toBeDisabled();
      await expect(
        page.getByRole("button", { name: "增加 哥伦比亚 娜玲珑 日晒 数量" }),
      ).toBeDisabled();

      // 删除售罄商品后仍剩库存不足商品，结算依然被阻止。
      await submitAndWait(
        page,
        page.getByRole("button", { name: "删除 哥伦比亚 娜玲珑 日晒" }),
      );
      await expect(page.getByText("已售罄，请删除")).toHaveCount(0);
      await expect(
        page.getByRole("button", { name: "去结算" }),
      ).toBeDisabled();

      // 连续减到库存上限后恢复可结算。
      const minus = page.getByRole("button", {
        name: "减少 埃塞俄比亚 古吉 罕贝拉 日晒 数量",
      });
      for (let step = 0; step < 2; step += 1) {
        await submitAndWait(page, minus);
      }
      await expect(
        page.getByLabel("埃塞俄比亚 古吉 罕贝拉 日晒 当前数量"),
      ).toHaveText(String(inStockProduct.stock));
      await expect(
        page.getByText(`库存仅剩 ${inStockProduct.stock} 件`),
      ).toHaveCount(0);
      await expect(page.getByRole("link", { name: "去结算" })).toHaveAttribute(
        "href",
        "/checkout",
      );
      await expect(page.getByRole("note")).toHaveCount(0);
    } finally {
      await sql`DELETE FROM "CartItem" WHERE "userId" = ${userId}`;
    }
  });

  test("角标总件数超过 99 显示 99+", async ({ page }) => {
    const email = uniqueEmail("badge");
    await registerViaUi(page, { nickname: "角标边界测试员", email });

    const sql = getSql();
    const userId = await getUserIdByEmail(sql, email);
    const products = [
      await getProductBySlug(sql, "ethiopia-yirgacheffe-washed"),
      await getProductBySlug(sql, "ethiopia-guji-natural"),
    ];

    for (const product of products) {
      await insertCartItem(sql, {
        userId,
        productId: product.id,
        quantity: 60,
      });
    }

    try {
      await page.goto("/cart");
      await expect(page.getByTestId("cart-badge")).toHaveText("99+");
      await expect(
        page.getByRole("link", { name: "购物车，120 件商品" }),
      ).toBeVisible();
    } finally {
      await sql`DELETE FROM "CartItem" WHERE "userId" = ${userId}`;
    }
  });
});
