import { expect, test, type Page } from "@playwright/test";

const BASE_URL = "http://localhost:3000";
const PASSWORD = "password123";
const SLUG = "ethiopia-yirgacheffe-washed";
const PRODUCT_NAME = "埃塞俄比亚 耶加雪菲 水洗";
const ADD_FORM_BUTTON = 'form:has(input[name="slug"]) button[type="submit"]';

function uniqueEmail(label: string): string {
  return `e2e-m205-${label}-${Date.now()}-${Math.random()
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

async function logoutViaMenu(page: Page) {
  const trigger = page.getByRole("button", { name: /^用户菜单：/ });
  await expect(trigger).toBeVisible();
  await waitForReact(page, 'button[aria-controls="user-menu-panel"]');
  if ((await trigger.getAttribute("aria-expanded")) !== "true") {
    await trigger.click();
  }
  const logoutButton = page.getByRole("button", { name: "退出登录" });
  await expect(logoutButton).toBeVisible();
  await Promise.all([
    page.waitForResponse((response) => response.request().method() === "POST"),
    logoutButton.click(),
  ]);
  await expect(
    page.getByRole("link", { name: "登录", exact: true }),
  ).toBeVisible({ timeout: 15000 });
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

test.describe("M2 账号与购物车闭环（M2-05）", () => {
  test.describe.configure({ timeout: 90_000 });

  test("注册 → 登出 → 未登录加购引导 → 登录 → 加购 → 改量 → 删除 → 空购物车", async ({
    page,
  }) => {
    const email = uniqueEmail("flow");
    const nickname = "闭环测试员";

    // 1. 注册并自动登录。
    await page.goto("/register");
    await expect(page.getByRole("heading", { name: "创建账号" })).toBeVisible();
    await waitForReact(page, 'form[aria-label="注册表单"] button[type="submit"]');
    await page.getByLabel("昵称").fill(nickname);
    await page.getByLabel("邮箱").fill(email);
    await page.getByLabel("密码", { exact: true }).fill(PASSWORD);
    await page.getByLabel("确认密码").fill(PASSWORD);
    await page.getByRole("button", { name: "注册", exact: true }).click();
    await expect(page).toHaveURL(`${BASE_URL}/`, { timeout: 15000 });
    await expect(page.getByText(nickname).first()).toBeVisible();
    await expect(page.getByTestId("cart-badge")).toHaveText("0");

    // 2. 登出，回到未登录状态。
    await logoutViaMenu(page);

    // 3. 未登录点击加购：跳转登录并记录返回商品页，不自动加购。
    await page.goto(`/products/${SLUG}`);
    await waitForReact(page, ADD_FORM_BUTTON);
    await page.getByLabel("数量").selectOption("2");
    await Promise.all([
      page.waitForURL(/\/login\?next=/),
      page.locator(ADD_FORM_BUTTON).click(),
    ]);

    const loginUrl = new URL(page.url());
    expect(loginUrl.pathname).toBe("/login");
    expect(loginUrl.searchParams.get("next")).toBe(`/products/${SLUG}`);
    await expect(
      page.getByRole("heading", { level: 1, name: "登录账号" }),
    ).toBeVisible();

    // 4. 登录后回到原商品页，不自动加购。
    await waitForReact(page, 'form[aria-label="登录表单"] button[type="submit"]');
    await page.getByLabel("邮箱").fill(email);
    await page.getByLabel("密码").fill(PASSWORD);
    await page.getByRole("button", { name: "登录", exact: true }).click();
    await expect(page).toHaveURL(`${BASE_URL}/products/${SLUG}`, {
      timeout: 15000,
    });
    await expect(
      page.getByRole("heading", { level: 1, name: PRODUCT_NAME }),
    ).toBeVisible();
    await expect(page.getByRole("status")).toHaveCount(0);
    await expect(page.getByTestId("cart-badge")).toHaveText("0");

    // 5. 手动加购 2 件，角标更新。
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

    // 6. 进入购物车核对小计/总计，改量到 3 件再减回 2 件。
    await page.goto("/cart");
    const summary = page
      .getByRole("heading", { name: "订单摘要" })
      .locator("..");
    await expect(summary).toContainText("2 件");
    await expect(summary).toContainText("¥116.00");
    await expect(summary).toContainText("包邮");
    await expect(summary).toContainText("无税");

    await submitAndWait(
      page,
      page.getByRole("button", { name: `增加 ${PRODUCT_NAME} 数量` }),
    );
    await expect(page.getByLabel(`${PRODUCT_NAME} 当前数量`)).toHaveText("3");
    await expect(page.getByTestId("cart-badge")).toHaveText("3");
    await expect(summary).toContainText("3 件");
    await expect(summary).toContainText("¥174.00");

    await submitAndWait(
      page,
      page.getByRole("button", { name: `减少 ${PRODUCT_NAME} 数量` }),
    );
    await expect(page.getByLabel(`${PRODUCT_NAME} 当前数量`)).toHaveText("2");
    await expect(page.getByTestId("cart-badge")).toHaveText("2");
    await expect(summary).toContainText("¥116.00");

    // 7. 删除商品后回到空购物车，角标归零。
    await submitAndWait(
      page,
      page.getByRole("button", { name: `删除 ${PRODUCT_NAME}` }),
    );
    await expect(page.getByText("购物车还是空的")).toBeVisible();
    await expect(page.getByRole("link", { name: "去逛逛" })).toBeVisible();
    await expect(page.getByTestId("cart-badge")).toHaveText("0");
    await expect(page.getByText(nickname).first()).toBeVisible();
  });
});
