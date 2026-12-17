import { expect, test, type Page } from "@playwright/test";

const BASE_URL = "http://localhost:3000";
const PASSWORD = "password123";

function uniqueEmail(label: string): string {
  return `e2e-m203-${label}-${Date.now()}-${Math.random()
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

async function loginViaUi(page: Page, email: string) {
  await waitForReact(page, 'form[aria-label="登录表单"] button[type="submit"]');
  await page.getByLabel("邮箱").fill(email);
  await page.getByLabel("密码").fill(PASSWORD);
  await page.getByRole("button", { name: "登录", exact: true }).click();
}

const addFormButton = 'form:has(input[name="slug"]) button[type="submit"]';

async function submitAddToCart(page: Page, quantity: number) {
  await waitForReact(page, addFormButton);
  await page.getByLabel("数量").selectOption(String(quantity));
  await Promise.all([
    page.waitForResponse(
      (response) =>
        response.request().method() === "POST" &&
        response.url().includes("/products/"),
    ),
    page.locator(addFormButton).click(),
  ]);
}

test.describe("购物车加购操作（M2-03）", () => {
  test("未登录加购跳转登录，登录后回商品页且不自动加购", async ({
    page,
  }) => {
    const email = uniqueEmail("anon-add");
    const nickname = "匿名加购测试员";
    const slug = "ethiopia-yirgacheffe-washed";

    await page.goto("/register");
    await registerViaUi(page, { nickname, email });
    await logoutViaMenu(page);

    await page.goto(`/products/${slug}`);
    await waitForReact(page, addFormButton);
    await page.getByLabel("数量").selectOption("2");

    await Promise.all([
      page.waitForURL(/\/login\?next=/),
      page.locator(addFormButton).click(),
    ]);

    const loginUrl = new URL(page.url());
    expect(loginUrl.pathname).toBe("/login");
    expect(loginUrl.searchParams.get("next")).toBe(`/products/${slug}`);
    await expect(
      page.getByRole("heading", { level: 1, name: "登录账号" }),
    ).toBeVisible();

    await loginViaUi(page, email);
    await expect(page).toHaveURL(`${BASE_URL}/products/${slug}`, {
      timeout: 15000,
    });
    await expect(
      page.getByRole("heading", {
        level: 1,
        name: "埃塞俄比亚 耶加雪菲 水洗",
      }),
    ).toBeVisible();

    // 登录回跳不自动加购：首次手动加购数量应为 2 而不是 4。
    await submitAddToCart(page, 2);
    await expect(page.getByRole("status")).toHaveText(
      "已加入购物车，当前数量 2 件。",
    );
  });

  test("同一商品重复加购合并，并按 min(库存, 99) 调整上限", async ({
    page,
  }) => {
    const email = uniqueEmail("merge");
    const nickname = "加购合并测试员";

    await page.goto("/register");
    await registerViaUi(page, { nickname, email });

    await page.goto("/products/ethiopia-yirgacheffe-washed");

    await submitAddToCart(page, 5);
    await expect(page.getByRole("status")).toHaveText(
      "已加入购物车，当前数量 5 件。",
    );

    await submitAddToCart(page, 5);
    await expect(page.getByRole("status")).toHaveText(
      "已加入购物车，当前数量 10 件。",
    );

    // 库存 24 件：10 + 20 应截断到 24。
    await submitAddToCart(page, 20);
    await expect(page.getByRole("status")).toHaveText(
      "已按库存上限调整，当前数量 24 件。",
    );

    // 已到上限再添加仍保持 24 并给出调整提示。
    await submitAddToCart(page, 1);
    await expect(page.getByRole("status")).toHaveText(
      "已按库存上限调整，当前数量 24 件。",
    );
  });

  test("同一账号在不同设备（浏览器上下文）共享购物车", async ({
    page,
    browser,
  }) => {
    const email = uniqueEmail("cross-device");
    const nickname = "跨设备测试员";

    await page.goto("/register");
    await registerViaUi(page, { nickname, email });

    await page.goto("/products/ethiopia-yirgacheffe-washed");
    await submitAddToCart(page, 2);
    await expect(page.getByRole("status")).toHaveText(
      "已加入购物车，当前数量 2 件。",
    );

    const secondContext = await browser.newContext({ baseURL: BASE_URL });
    const secondPage = await secondContext.newPage();

    await secondPage.goto("/login");
    await loginViaUi(secondPage, email);
    await expect(secondPage).toHaveURL(`${BASE_URL}/`, { timeout: 15000 });

    await secondPage.goto("/products/ethiopia-yirgacheffe-washed");
    await submitAddToCart(secondPage, 3);
    await expect(secondPage.getByRole("status")).toHaveText(
      "已加入购物车，当前数量 5 件。",
    );

    await secondContext.close();
  });
});
