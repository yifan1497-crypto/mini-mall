import { expect, test, type Page } from "@playwright/test";

const BASE_URL = "http://localhost:3000";
const PASSWORD = "password123";
const SLUG = "ethiopia-yirgacheffe-washed";
const ADD_FORM_BUTTON = 'form:has(input[name="slug"]) button[type="submit"]';

function uniqueEmail(label: string): string {
  return `e2e-m402-${label}-${Date.now()}-${Math.random()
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

test.describe("加载与操作反馈（M4-02）", () => {
  test.describe.configure({ timeout: 90_000 });

  test("加购、改数量、删除、清空均出现 Toast 反馈", async ({ page }) => {
    const email = uniqueEmail("toast");
    await registerViaUi(page, { nickname: "Toast 测试员", email });

    // 加购成功 Toast。
    await page.goto(`/products/${SLUG}`);
    await waitForReact(page, ADD_FORM_BUTTON);
    await Promise.all([
      page.waitForResponse(
        (response) =>
          response.request().method() === "POST" &&
          response.url().includes(`/products/${SLUG}`),
      ),
      page.locator(ADD_FORM_BUTTON).click(),
    ]);
    await expect(
      page.locator("[data-sonner-toast]").filter({ hasText: "已加入购物车" }),
    ).toBeVisible();

    await page.goto("/cart");
    const quantityLabel = page.getByLabel(
      "埃塞俄比亚 耶加雪菲 水洗 当前数量",
    );
    await expect(quantityLabel).toHaveText("1");

    // 改数量 Toast。
    await Promise.all([
      page.waitForResponse(
        (response) =>
          response.request().method() === "POST" &&
          response.url().includes("/cart"),
      ),
      page
        .getByRole("button", { name: "增加 埃塞俄比亚 耶加雪菲 水洗 数量" })
        .click(),
    ]);
    await expect(quantityLabel).toHaveText("2");
    await expect(
      page.locator("[data-sonner-toast]").filter({ hasText: "购物车数量已更新" }),
    ).toBeVisible();

    // 删除单件 Toast 与空状态。
    await Promise.all([
      page.waitForResponse(
        (response) =>
          response.request().method() === "POST" &&
          response.url().includes("/cart"),
      ),
      page
        .getByRole("button", { name: "删除 埃塞俄比亚 耶加雪菲 水洗" })
        .click(),
    ]);
    await expect(page.getByText("购物车还是空的")).toBeVisible();
    await expect(
      page.locator("[data-sonner-toast]").filter({ hasText: "已从购物车移除" }),
    ).toBeVisible();

    // 清空购物车 Toast。
    await page.goto(`/products/${SLUG}`);
    await waitForReact(page, ADD_FORM_BUTTON);
    await Promise.all([
      page.waitForResponse(
        (response) =>
          response.request().method() === "POST" &&
          response.url().includes(`/products/${SLUG}`),
      ),
      page.locator(ADD_FORM_BUTTON).click(),
    ]);
    await page.goto("/cart");
    await page.getByRole("button", { name: "清空购物车" }).click();
    await expect(page.getByRole("alertdialog")).toBeVisible();
    await page.getByRole("button", { name: "确认清空" }).click();
    await expect(page.getByText("购物车还是空的")).toBeVisible();
    await expect(
      page.locator("[data-sonner-toast]").filter({ hasText: "购物车已清空" }),
    ).toBeVisible();
  });

  test("路由切换时主内容区显示加载状态", async ({ page }) => {
    await page.route(
      (url) =>
        url.pathname === "/products" && url.searchParams.has("_rsc"),
      async (route) => {
        await new Promise((resolve) => setTimeout(resolve, 1200));
        await route.continue();
      },
    );

    await page.goto("/");
    await page.getByRole("link", { name: "浏览咖啡豆" }).first().click();
    await expect(
      page.getByRole("status", { name: "正在加载咖啡豆列表…" }),
    ).toBeVisible({ timeout: 5000 });
    await expect(
      page.getByRole("heading", { level: 1, name: "全部咖啡豆" }),
    ).toBeVisible({ timeout: 15000 });
    await expect(
      page.getByRole("status", { name: "正在加载咖啡豆列表…" }),
    ).toHaveCount(0);
  });
});
