import { expect, test, type Page } from "@playwright/test";
import { getSql, getUserIdByEmail } from "../support/e2e-db";

const BASE_URL = "http://localhost:3000";
const PASSWORD = "password123";

function uniqueEmail(label: string): string {
  return `e2e-m501-${label}-${Date.now()}-${Math.random()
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

async function openUserMenu(page: Page) {
  const trigger = page.getByRole("button", { name: /^用户菜单：/ });
  await expect(trigger).toBeVisible();
  await waitForReact(page, 'button[aria-controls="user-menu-panel"]');
  if ((await trigger.getAttribute("aria-expanded")) !== "true") {
    await trigger.click();
  }
  await expect(page.locator("#user-menu-panel")).toBeVisible();
}

async function deleteTestUser(
  sql: ReturnType<typeof getSql>,
  userId: string,
) {
  await sql`DELETE FROM "Order" WHERE "userId" = ${userId}`;
  await sql`DELETE FROM "CartItem" WHERE "userId" = ${userId}`;
  await sql`DELETE FROM "Session" WHERE "userId" = ${userId}`;
  await sql`DELETE FROM "Account" WHERE "userId" = ${userId}`;
  await sql`DELETE FROM "User" WHERE id = ${userId}`;
}

test.describe("管理员角色与后台骨架（M5-01 / AAC-01）", () => {
  test.describe.configure({ timeout: 90_000 });

  test("匿名访问 /admin 跳转登录并记录 next", async ({ page }) => {
    await page.goto("/admin");

    await expect(page).toHaveURL(/\/login\?next=%2Fadmin$/);
    const url = new URL(page.url());
    expect(url.pathname).toBe("/login");
    expect(url.searchParams.get("next")).toBe("/admin");
    await expect(
      page.getByRole("heading", { level: 1, name: "登录账号" }),
    ).toBeVisible();
    await expect(
      page.getByRole("heading", { level: 1, name: "后台管理" }),
    ).toHaveCount(0);
  });

  test("普通用户看不到后台入口，直接访问后台页面被服务端拒绝", async ({
    page,
  }) => {
    const email = uniqueEmail("user");
    const sql = getSql();
    await registerViaUi(page, { nickname: "普通用户", email });
    const userId = await getUserIdByEmail(sql, email);

    try {
      // 普通用户菜单中不出现“后台管理”入口。
      await openUserMenu(page);
      await expect(
        page.getByRole("link", { name: "后台管理", exact: true }),
      ).toHaveCount(0);
      await expect(
        page
          .locator("#user-menu-panel")
          .getByRole("link", { name: "我的订单", exact: true }),
      ).toBeVisible();
      await page.keyboard.press("Escape");
      await expect(page.locator("#user-menu-panel")).toBeHidden();

      // 直接输入后台 URL 与子页面 URL 均被重定向回首页，且不渲染后台内容。
      for (const path of ["/admin", "/admin/products", "/admin/orders", "/admin/users"]) {
        await page.goto(path);
        await expect(page).toHaveURL(`${BASE_URL}/`);
        await expect(
          page.getByRole("heading", { level: 1 }),
        ).toContainText("少量、精选");
        await expect(
          page.getByRole("navigation", { name: "后台导航" }),
        ).toHaveCount(0);
        await expect(page.getByText("MINI MALL ADMIN")).toHaveCount(0);
      }
    } finally {
      await deleteTestUser(sql, userId);
    }
  });

  test("管理员可访问后台骨架、侧边栏各入口与返回商店", async ({ page }) => {
    const email = uniqueEmail("admin");
    const sql = getSql();
    await registerViaUi(page, { nickname: "测试管理员", email });
    const userId = await getUserIdByEmail(sql, email);

    try {
      // 测试中临时将该用户设为管理员（角色字段 input:false，只能经服务端/DB 修改）。
      await sql`
        UPDATE "User" SET role = 'ADMIN', "updatedAt" = NOW() WHERE id = ${userId}
      `;
      await page.reload();
      await expect(page.getByText("测试管理员").first()).toBeVisible();

      // 管理员菜单显示“后台管理”入口并可进入。
      await openUserMenu(page);
      const adminEntry = page.getByRole("link", {
        name: "后台管理",
        exact: true,
      });
      await expect(adminEntry).toHaveAttribute("href", "/admin");
      await adminEntry.click();
      await expect(page).toHaveURL(`${BASE_URL}/admin`);
      await expect(
        page.getByRole("heading", { level: 1, name: "后台管理" }),
      ).toBeVisible();
      await expect(page.getByText("MINI MALL ADMIN")).toBeVisible();
      await expect(page.getByText(email)).toBeVisible();

      // 侧边栏包含看板、商品、订单、用户与返回商店。
      const nav = page.getByRole("navigation", { name: "后台导航" });
      await expect(nav).toBeVisible();
      for (const [label, href] of [
        ["看板", "/admin"],
        ["商品", "/admin/products"],
        ["订单", "/admin/orders"],
        ["用户", "/admin/users"],
      ] as const) {
        await expect(
          nav.getByRole("link", { name: label, exact: true }),
        ).toHaveAttribute("href", href);
      }

      // 各子页面均可访问且标题正确（页面守卫独立放行管理员）。
      await nav.getByRole("link", { name: "商品", exact: true }).click();
      await expect(page).toHaveURL(`${BASE_URL}/admin/products`);
      await expect(
        page.getByRole("heading", { level: 1, name: "商品管理" }),
      ).toBeVisible();

      await nav.getByRole("link", { name: "订单", exact: true }).click();
      await expect(page).toHaveURL(`${BASE_URL}/admin/orders`);
      await expect(
        page.getByRole("heading", { level: 1, name: "订单管理" }),
      ).toBeVisible();

      await nav.getByRole("link", { name: "用户", exact: true }).click();
      await expect(page).toHaveURL(`${BASE_URL}/admin/users`);
      await expect(
        page.getByRole("heading", { level: 1, name: "用户列表" }),
      ).toBeVisible();

      // 返回商店回到前台首页。
      await page.getByRole("link", { name: "返回商店" }).click();
      await expect(page).toHaveURL(`${BASE_URL}/`);
      await expect(
        page.getByRole("heading", { level: 1 }),
      ).toContainText("少量、精选");
    } finally {
      await deleteTestUser(sql, userId);
    }
  });
});
