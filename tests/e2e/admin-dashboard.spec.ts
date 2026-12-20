import { expect, test, type Page } from "@playwright/test";
import { getSql, getUserIdByEmail } from "../support/e2e-db";

const BASE_URL = "http://localhost:3000";
const PASSWORD = "password123";

function uniqueSuffix(): string {
  return `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

function uniqueEmail(label: string): string {
  return `e2e-m509-${label}-${uniqueSuffix()}@example.com`;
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

async function createAdminUser(page: Page, label: string) {
  const sql = getSql();
  const email = uniqueEmail(label);
  await registerViaUi(page, { nickname: "看板测试管理员", email });
  const userId = await getUserIdByEmail(sql, email);
  await sql`
    UPDATE "User" SET role = 'ADMIN', "updatedAt" = NOW() WHERE id = ${userId}
  `;
  return userId;
}

async function deleteTestUser(
  sql: ReturnType<typeof getSql>,
  userId: string,
) {
  if (!userId) return;
  await sql`DELETE FROM "Order" WHERE "userId" = ${userId}`;
  await sql`DELETE FROM "CartItem" WHERE "userId" = ${userId}`;
  await sql`DELETE FROM "Session" WHERE "userId" = ${userId}`;
  await sql`DELETE FROM "Account" WHERE "userId" = ${userId}`;
  await sql`DELETE FROM "User" WHERE id = ${userId}`;
}

test.describe("后台数据看板（M5-09 / AAC-08）", () => {
  test.describe.configure({ timeout: 120_000 });

  test("管理员查看看板四张统计卡片，数值格式正确且标注模拟销售额口径", async ({
    page,
  }) => {
    const sql = getSql();
    const adminUserId = await createAdminUser(page, "cards-admin");

    try {
      await page.goto("/admin");
      await expect(
        page.getByRole("heading", { level: 1, name: "后台管理" }),
      ).toBeVisible();

      for (const [title, testId] of [
        ["累计订单数", "dashboard-total-orders"],
        ["模拟销售额", "dashboard-total-sales"],
        ["待发货订单数", "dashboard-pending-orders"],
        ["低库存商品数", "dashboard-low-stock"],
      ] as const) {
        await expect(
          page.getByRole("heading", { level: 2, name: title }),
        ).toBeVisible();
        await expect(page.getByTestId(testId)).toBeVisible();
      }

      const totalOrders = await page
        .getByTestId("dashboard-total-orders")
        .textContent();
      expect(totalOrders).toMatch(/^\d+$/);
      const pendingOrders = await page
        .getByTestId("dashboard-pending-orders")
        .textContent();
      expect(pendingOrders).toMatch(/^\d+$/);
      const lowStock = await page
        .getByTestId("dashboard-low-stock")
        .textContent();
      expect(lowStock).toMatch(/^\d+$/);

      const totalSales = await page
        .getByTestId("dashboard-total-sales")
        .textContent();
      expect(totalSales).toMatch(/^¥[\d,]+\.\d{2}$/);

      await expect(
        page.getByText("模拟销售额", { exact: true }),
      ).toBeVisible();
      await expect(page.getByText("不含已取消订单").first()).toBeVisible();
      await expect(
        page.getByText("全部商品中库存 ≤ 5 的数量"),
      ).toBeVisible();

      // 平板与桌面宽度无横向溢出。
      for (const width of [768, 1024, 1440]) {
        await page.setViewportSize({ width, height: 900 });
        const overflow = await page.evaluate(
          () =>
            document.documentElement.scrollWidth >
            document.documentElement.clientWidth,
        );
        expect(overflow, `${width}px 看板横向溢出`).toBe(false);
        await expect(
          page.getByRole("heading", { level: 1, name: "后台管理" }),
        ).toBeVisible();
      }

      // 刷新后仍可正常加载。
      await page.reload();
      await expect(
        page.getByTestId("dashboard-total-orders"),
      ).toBeVisible();
    } finally {
      await deleteTestUser(sql, adminUserId);
    }
  });

  test("匿名与普通用户无法访问看板", async ({ browser }) => {
    const sql = getSql();
    const anonContext = await browser.newContext();
    const anonPage = await anonContext.newPage();
    const userContext = await browser.newContext();
    const userPage = await userContext.newPage();
    const normalEmail = uniqueEmail("normal");
    let normalUserId = "";

    try {
      await anonPage.goto("/admin");
      await expect(anonPage).toHaveURL(/\/login\?next=%2Fadmin$/);
      await expect(
        anonPage.getByRole("heading", { level: 1, name: "登录账号" }),
      ).toBeVisible();
      await expect(anonPage.getByTestId("dashboard-total-orders")).toHaveCount(
        0,
      );

      await registerViaUi(userPage, {
        nickname: "普通权限看板测试员",
        email: normalEmail,
      });
      normalUserId = await getUserIdByEmail(sql, normalEmail);
      await userPage.goto("/admin");
      await expect(userPage).toHaveURL(`${BASE_URL}/`);
      await expect(
        userPage.getByRole("heading", { level: 1, name: "后台管理" }),
      ).toHaveCount(0);
      await expect(userPage.getByTestId("dashboard-total-orders")).toHaveCount(
        0,
      );
    } finally {
      await deleteTestUser(sql, normalUserId);
      await anonContext.close();
      await userContext.close();
    }
  });
});
