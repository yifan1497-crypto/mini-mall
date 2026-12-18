import { expect, test, type Page } from "@playwright/test";
import { CHECKOUT_NOTICES } from "../../lib/checkout-validation";

const BASE_URL = "http://localhost:3000";
const PASSWORD = "password123";

function uniqueEmail(label: string): string {
  return `e2e-m202-${label}-${Date.now()}-${Math.random()
    .toString(36)
    .slice(2, 8)}@example.com`;
}

async function registerViaUi(
  page: Page,
  input: { nickname: string; email: string },
) {
  await expect(page.getByRole("heading", { name: "创建账号" })).toBeVisible();
  await page.getByLabel("昵称").fill(input.nickname);
  await page.getByLabel("邮箱").fill(input.email);
  await page.getByLabel("密码", { exact: true }).fill(PASSWORD);
  await page.getByLabel("确认密码").fill(PASSWORD);
  await page.getByRole("button", { name: "注册", exact: true }).click();
}

async function logoutViaMenu(page: Page) {
  const trigger = page.getByRole("button", { name: /^用户菜单：/ });
  await expect(trigger).toBeVisible();
  // 等待 React 水合完成，避免开发服务器并行编译时点击发生在事件绑定前。
  await page.waitForFunction(() => {
    const button = document.querySelector(
      'button[aria-controls="user-menu-panel"]',
    );
    return Boolean(
      button && Object.keys(button).some((key) => key.startsWith("__react")),
    );
  });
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

test.describe("受保护路由与会话（M2-02）", () => {
  test("未登录访问购物车、结算、我的订单跳转登录并记录 next", async ({
    page,
  }) => {
    for (const [path, heading] of [
      ["/cart", "登录账号"],
      ["/checkout", "登录账号"],
      ["/orders", "登录账号"],
    ] as const) {
      await page.goto(path);
      await expect(page).toHaveURL(/\/login\?next=/);

      const url = new URL(page.url());
      expect(url.pathname).toBe("/login");
      expect(url.searchParams.get("next")).toBe(path);
      await expect(
        page.getByRole("heading", { level: 1, name: heading }),
      ).toBeVisible();
    }
  });

  test("从受保护页跳转注册，成功后回原页面；登出后再次被拦截", async ({
    page,
  }) => {
    const email = uniqueEmail("register-next");
    const nickname = "受保护测试员";

    await page.goto("/orders");
    await expect(page).toHaveURL(/\/login\?next=%2Forders$/);
    await expect(
      page.getByRole("heading", { level: 1, name: "登录账号" }),
    ).toBeVisible();

    await page.getByRole("link", { name: "去注册" }).click();
    await expect(page).toHaveURL(/\/register\?next=%2Forders$/);
    expect(new URL(page.url()).searchParams.get("next")).toBe("/orders");

    await registerViaUi(page, { nickname, email });
    await expect(page).toHaveURL(`${BASE_URL}/orders`, { timeout: 15000 });
    await expect(
      page.getByRole("heading", { level: 1, name: "我的订单" }),
    ).toBeVisible();
    await expect(page.getByText(nickname).first()).toBeVisible();

    await page.goto("/cart");
    await expect(
      page.getByRole("heading", { level: 1, name: "购物车" }),
    ).toBeVisible();

    // 空购物车访问结算页按 M3-01 规则退回购物车并提示。
    await page.goto("/checkout");
    await expect(page).toHaveURL(`${BASE_URL}/cart?notice=empty`);
    await expect(page.getByText(CHECKOUT_NOTICES.empty)).toBeVisible();

    await logoutViaMenu(page);
    await expect(page).toHaveURL(`${BASE_URL}/`);

    // 登出后会话立即失效，受保护页面重新跳转登录并带上 next。
    await page.goto("/cart");
    await expect(page).toHaveURL(/\/login\?next=%2Fcart$/);
    expect(new URL(page.url()).searchParams.get("next")).toBe("/cart");
  });

  test("登录后返回原受保护页面", async ({ page }) => {
    const email = uniqueEmail("login-next");
    const nickname = "回跳测试员";

    await page.goto("/register");
    await registerViaUi(page, { nickname, email });
    await expect(page).toHaveURL(`${BASE_URL}/`, { timeout: 15000 });
    await logoutViaMenu(page);

    await page.goto("/cart");
    await expect(page).toHaveURL(/\/login\?next=%2Fcart$/);
    expect(new URL(page.url()).searchParams.get("next")).toBe("/cart");

    // 先输错密码，确认错误后 next 仍保留，正确登录后依然回到原页面。
    await page.getByLabel("邮箱").fill(email);
    await page.getByLabel("密码").fill("wrong-password");
    await page.getByRole("button", { name: "登录", exact: true }).click();
    await expect(page.locator("form p[role=alert]")).toHaveText(
      "邮箱或密码错误",
    );
    await expect(page.locator('input[name="next"]')).toHaveValue("/cart");

    await page.getByLabel("密码").fill(PASSWORD);
    await page.getByRole("button", { name: "登录", exact: true }).click();

    await expect(page).toHaveURL(`${BASE_URL}/cart`, { timeout: 15000 });
    await expect(
      page.getByRole("heading", { level: 1, name: "购物车" }),
    ).toBeVisible();
  });

  test("开放重定向尝试被拦截，篡改隐藏 next 也无法跳转外站", async ({
    page,
    browser,
  }) => {
    const email = uniqueEmail("open-redirect");
    const nickname = "重定向测试员";

    await page.goto("/register");
    await registerViaUi(page, { nickname, email });
    await expect(page).toHaveURL(`${BASE_URL}/`, { timeout: 15000 });
    await logoutViaMenu(page);

    const payloads = ["https://evil.com", "//evil.com", "/\\evil.com"];

    for (const payload of payloads) {
      const context = await browser.newContext({ baseURL: BASE_URL });
      const attackPage = await context.newPage();

      await attackPage.goto(
        `/login?next=${encodeURIComponent(payload)}`,
      );
      // 页面渲染时已把非法 next 归一化为 "/"。
      await expect(attackPage.locator('input[name="next"]')).toHaveValue("/");

      // 模拟攻击者篡改隐藏字段，服务端必须再次校验。
      await attackPage
        .locator('input[name="next"]')
        .evaluate((input, value) => {
          (input as HTMLInputElement).value = value;
        }, payload);

      await attackPage.getByLabel("邮箱").fill(email);
      await attackPage.getByLabel("密码").fill(PASSWORD);
      await attackPage
        .getByRole("button", { name: "登录", exact: true })
        .click();

      await expect(attackPage).toHaveURL(`${BASE_URL}/`, {
        timeout: 15000,
      });
      expect(new URL(attackPage.url()).origin).toBe(BASE_URL);
      await context.close();
    }
  });

  for (const width of [360, 768, 1024, 1440]) {
    test(`宽度 ${width} 登录页与受保护页跳转无横向滚动`, async ({ page }) => {
      await page.setViewportSize({ width, height: 900 });

      for (const path of ["/cart", "/checkout", "/orders"]) {
        await page.goto(path);
        await expect(page).toHaveURL(/\/login\?next=/);
        const hasHorizontalOverflow = await page.evaluate(
          () =>
            document.documentElement.scrollWidth >
            document.documentElement.clientWidth,
        );
        expect(hasHorizontalOverflow, `${path} 在 ${width}px 溢出`).toBe(false);
      }
    });
  }
});
