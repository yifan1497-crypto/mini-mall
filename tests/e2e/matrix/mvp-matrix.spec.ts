import { expect, test, type Page } from "@playwright/test";
import { getSql, getUserIdByEmail } from "../../support/e2e-db";

const BASE_URL = "http://localhost:3000";
const PASSWORD = "password123";
const SEEDED_SLUG = "ethiopia-yirgacheffe-washed";
const SEEDED_NAME = "埃塞俄比亚 耶加雪菲 水洗";
const ADD_FORM_BUTTON = 'form:has(input[name="slug"]) button[type="submit"]';

function sanitize(value: string): string {
  return value.replace(/[^a-z0-9]/gi, "").toLowerCase();
}

async function waitForReact(page: Page, selector: string) {
  await page.waitForFunction((sel) => {
    const element = document.querySelector(sel);
    return Boolean(
      element && Object.keys(element).some((key) => key.startsWith("__react")),
    );
  }, selector);
}

async function expectNoHorizontalOverflow(page: Page, label: string) {
  const overflow = await page.evaluate(
    () =>
      document.documentElement.scrollWidth >
      document.documentElement.clientWidth,
  );
  expect(overflow, `${label} 出现横向溢出`).toBe(false);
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
  await expect(page).toHaveURL(`${BASE_URL}/`, { timeout: 20_000 });
  await expect(page.getByText(input.nickname).first()).toBeVisible();
}

async function cleanup(
  sql: ReturnType<typeof getSql>,
  userId: string,
  productId: string,
) {
  if (userId) {
    await sql`DELETE FROM "Order" WHERE "userId" = ${userId}`;
    await sql`DELETE FROM "CartItem" WHERE "userId" = ${userId}`;
    await sql`DELETE FROM "Session" WHERE "userId" = ${userId}`;
    await sql`DELETE FROM "Account" WHERE "userId" = ${userId}`;
    await sql`DELETE FROM "User" WHERE id = ${userId}`;
  }
  await sql`DELETE FROM "Product" WHERE id = ${productId}`;
}

test.describe("浏览器矩阵主流程冒烟（AC-29，M4-07）", () => {
  test("浏览 → 搜索 → 注册 → 加购 → 结算 → 模拟支付 → 订单详情/列表", async ({
    page,
  }, testInfo) => {
    const project = sanitize(testInfo.project.name);
    const stamp = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
    const email = `e2e-m407-matrix-${project}-${stamp}@example.com`;
    const nickname = `矩阵${project}`.slice(0, 20);
    const productId = `e2e-matrix-product-${project}-${stamp}`;
    const productSlug = `e2e-matrix-${project}-${stamp}`;
    const productName = `矩阵测试豆 ${project}`;
    const sql = getSql();
    let userId = "";
    let productCreated = false;

    try {
      // 1. 首页可见且无横向溢出。
      await page.goto("/");
      await expect(page.getByRole("heading", { level: 1 })).toContainText(
        "少量、精选",
      );
      await expectNoHorizontalOverflow(page, "首页");

      // 2. 商品列表与搜索（移动端先展开筛选面板）。
      await page.goto("/products");
      await expect(page.getByRole("article").first()).toBeVisible();
      expect(await page.getByRole("article").count()).toBeGreaterThanOrEqual(
        12,
      );
      await expectNoHorizontalOverflow(page, "商品列表");

      const width = page.viewportSize()?.width ?? 1280;
      if (width < 768) {
        await page.getByRole("button", { name: "筛选与搜索" }).click();
      }
      await page.getByRole("searchbox", { name: "搜索" }).fill("耶加雪菲");
      await Promise.all([
        page.waitForURL(/\/products\?q=/),
        page.getByRole("button", { name: "应用筛选" }).click(),
      ]);
      await expect(page.getByRole("article")).toHaveCount(1);
      await expect(
        page.getByRole("article", { name: SEEDED_NAME }),
      ).toBeVisible();

      // 3. 种子商品详情完整。
      await page.goto(`/products/${SEEDED_SLUG}`);
      await expect(
        page.getByRole("heading", { level: 1, name: SEEDED_NAME }),
      ).toBeVisible();
      await expect(page.getByText("¥58.00")).toBeVisible();
      await expectNoHorizontalOverflow(page, "商品详情");

      // 4. 注册并自动登录。
      await registerViaUi(page, { nickname, email });
      userId = await getUserIdByEmail(sql, email);

      // 5. 创建临时商品（避免并行修改种子商品库存），加购 2 件。
      await sql`
        INSERT INTO "Product" (
          id, slug, name, origin, process, roast, "flavorTags",
          "weightGrams", "priceCents", stock, description, "imageUrl",
          "isActive", "isFeatured", "createdAt", "updatedAt"
        )
        VALUES (
          ${productId}, ${productSlug}, ${productName}, ${"云南"},
          ${"WASHED"}::"ProcessMethod", ${"MEDIUM"}::"RoastLevel",
          ARRAY['矩阵测试', '坚果']::text[], 200, 12345, 5,
          ${"浏览器矩阵冒烟使用的临时商品。"},
          ${"/images/products/yunnan-baoshan-honey.webp"},
          true, false, NOW(), NOW()
        )
      `;
      productCreated = true;

      await page.goto(`/products/${productSlug}`);
      await expect(
        page.getByRole("heading", { level: 1, name: productName }),
      ).toBeVisible();
      await waitForReact(page, ADD_FORM_BUTTON);
      await page.getByLabel("数量").selectOption("2");
      await Promise.all([
        page.waitForResponse(
          (response) =>
            response.request().method() === "POST" &&
            response.url().includes(`/products/${productSlug}`),
        ),
        page.locator(ADD_FORM_BUTTON).click(),
      ]);
      await expect(page.getByRole("status")).toContainText("已加入购物车");
      await expect(page.getByTestId("cart-badge")).toHaveText("2");

      // 6. 结算并确认模拟支付（2 × ¥123.45 = ¥246.90）。
      await page.goto("/checkout");
      await expect(
        page.getByRole("heading", { level: 1, name: "结算" }),
      ).toBeVisible();
      await expectNoHorizontalOverflow(page, "结算页");
      await waitForReact(
        page,
        'form[aria-label="收货信息表单"] button[type="submit"]',
      );
      await page.getByLabel("收货人姓名").fill("矩阵收货人");
      await page.getByLabel("手机号").fill("13800138000");
      await page.getByLabel("收货地址").fill("云南省保山市隆阳区某路 2 号");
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
      await expect(dialog).toContainText("¥246.90");
      await Promise.all([
        page.waitForResponse(
          (response) =>
            response.request().method() === "POST" &&
            response.url().includes("/checkout"),
        ),
        page.getByRole("button", { name: "确认支付" }).click(),
      ]);

      // 7. 成功页：订单号、快照、金额、状态与角标清零。
      await expect(page).toHaveURL(
        new RegExp(`${BASE_URL}/orders/[^/]+/success$`),
        { timeout: 30_000 },
      );
      await expect(
        page.getByRole("heading", { level: 1, name: "下单成功" }),
      ).toBeVisible();
      const orderId = new URL(page.url()).pathname.split("/")[2];
      const orderNo = (
        await page.getByTestId("order-number").innerText()
      ).trim();
      expect(orderNo).toMatch(/MM\d{8}\d{4,}/);
      const successItems = page.getByRole("list", { name: "订单商品" });
      await expect(successItems).toContainText(productName);
      await expect(successItems).toContainText("200g · ¥123.45 × 2");
      await expect(successItems).toContainText("¥246.90");
      await expect(page.getByText("待发货").first()).toBeVisible();
      await expect(page.getByTestId("cart-badge")).toHaveText("0");

      // 8. 模拟商品被编辑/下架：详情 404，历史订单快照与金额不变。
      await sql`
        UPDATE "Product"
        SET name = ${"改名后的矩阵测试豆"}, "priceCents" = 99900,
            "isActive" = false, "updatedAt" = NOW()
        WHERE id = ${productId}
      `;
      const gone = await page.goto(`/products/${productSlug}`);
      expect(gone?.status()).toBe(404);

      await page.goto(`/orders/${orderId}`);
      await expect(
        page.getByRole("heading", { level: 1, name: "订单详情" }),
      ).toBeVisible();
      await expect(page.getByTestId("order-number")).toHaveText(orderNo);
      const detailItems = page.getByRole("list", { name: "订单商品" });
      await expect(detailItems).toContainText(productName);
      await expect(detailItems).toContainText("200g · ¥123.45 × 2");
      await expect(detailItems).toContainText("¥246.90");
      await expect(detailItems).not.toContainText("改名后的矩阵测试豆");
      await expect(
        page.getByText("应付总额").locator(".."),
      ).toContainText("¥246.90");
      await expect(page.getByRole("button", { name: /取消/ })).toHaveCount(0);
      await expectNoHorizontalOverflow(page, "订单详情");

      // 9. 订单列表按时间展示该订单并可进入详情。
      await page.goto("/orders");
      await expect(
        page.getByRole("heading", { level: 1, name: "我的订单" }),
      ).toBeVisible();
      const row = page.getByRole("article", { name: `订单 ${orderNo}` });
      await expect(row).toBeVisible();
      await expect(row).toContainText("¥246.90");
      await expect(row).toContainText("待发货");
      await expect(
        row.getByRole("link", { name: "查看详情" }),
      ).toHaveAttribute("href", `/orders/${orderId}`);
      await expectNoHorizontalOverflow(page, "订单列表");
    } finally {
      await cleanup(sql, userId, productCreated ? productId : "");
    }
  });
});
