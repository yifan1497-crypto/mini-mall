import { expect, test, type Page } from "@playwright/test";

function uniqueEmail(label: string): string {
  return `e2e-m201-${label}-${Date.now()}-${Math.random()
    .toString(36)
    .slice(2, 8)}@example.com`;
}

const PASSWORD = "password123";

async function openUserMenu(page: Page) {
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
  await expect(page.getByRole("button", { name: "退出登录" })).toBeVisible();
}

async function logoutViaMenu(page: Page) {
  await openUserMenu(page);
  const logoutButton = page.getByRole("button", { name: "退出登录" });
  await Promise.all([
    page.waitForResponse((response) => response.request().method() === "POST"),
    logoutButton.click(),
  ]);
  await expect(
    page.getByRole("link", { name: "登录", exact: true }),
  ).toBeVisible({ timeout: 15000 });
}

test.describe("注册、登录与登出（M2-01）", () => {
  test("注册字段级校验：邮箱格式、密码长度、两次不一致、昵称超长", async ({
    page,
  }) => {
    await page.goto("/register");

    await page.getByLabel("昵称").fill("a");
    await page.getByLabel("邮箱").fill("bad-email");
    await page.getByLabel("密码", { exact: true }).fill("short");
    await page.getByLabel("确认密码").fill("different");
    await page.getByRole("button", { name: "注册", exact: true }).click();

    await expect(page.locator("#register-name-error")).toHaveText(
      "昵称需为 2~20 个字符。",
    );
    await expect(page.locator("#register-email-error")).toHaveText(
      "请输入有效的邮箱地址。",
    );
    await expect(page.locator("#register-password-error")).toContainText("8~64");
    await expect(page.locator("#register-confirm-password-error")).toHaveText(
      "两次输入的密码不一致。",
    );
    await expect(page).toHaveURL(/\/register$/);
    // 出错后保留昵称与邮箱，避免用户重新填写。
    await expect(page.getByLabel("昵称")).toHaveValue("a");
    await expect(page.getByLabel("邮箱")).toHaveValue("bad-email");

    await page.getByLabel("昵称").fill("a".repeat(21));
    await page.getByLabel("邮箱").fill(uniqueEmail("long-name"));
    await page.getByLabel("密码", { exact: true }).fill(PASSWORD);
    await page.getByLabel("确认密码").fill(PASSWORD);
    await page.getByRole("button", { name: "注册", exact: true }).click();

    await expect(page.locator("#register-name-error")).toHaveText(
      "昵称需为 2~20 个字符。",
    );
    await expect(page).toHaveURL(/\/register$/);
  });

  test("注册成功自动登录、刷新保持、用户菜单与登出后刷新", async ({
    page,
    browser,
  }) => {
    const email = uniqueEmail("register");
    const nickname = "咖啡测试员";

    await page.goto("/register");
    await page.getByLabel("昵称").fill(`  ${nickname}  `);
    await page.getByLabel("邮箱").fill(email.toUpperCase());
    await page.getByLabel("密码", { exact: true }).fill(PASSWORD);
    await page.getByLabel("确认密码").fill(PASSWORD);
    await page.getByRole("button", { name: "注册", exact: true }).click();

    await expect(page).toHaveURL("http://localhost:3000/", {
      timeout: 15000,
    });
    await expect(page.getByText(nickname).first()).toBeVisible();

    // 邮箱已规范化为小写，会话有效期约 7 天。
    const sessionResponse = await page.request.get("/api/auth/get-session");
    const session = await sessionResponse.json();
    expect(session.user.email).toBe(email.toLowerCase());
    expect(session.user.name).toBe(nickname);
    expect(session.user.role).toBe("USER");
    // HTTP get-session 响应不暴露 session.token。
    expect(session.session).not.toHaveProperty("token");
    const remainingDays =
      (new Date(session.session.expiresAt).getTime() - Date.now()) /
      (24 * 60 * 60 * 1000);
    expect(remainingDays).toBeGreaterThan(6.9);
    expect(remainingDays).toBeLessThanOrEqual(7.01);

    // 刷新后仍保持登录。
    await page.reload();
    await expect(page.getByText(nickname).first()).toBeVisible();
    await expect(
      page.getByRole("link", { name: "登录", exact: true }),
    ).toHaveCount(0);

    // 已登录访问登录/注册页跳回首页。
    await page.goto("/login");
    await expect(page).toHaveURL("http://localhost:3000/", {
      timeout: 15000,
    });
    await page.goto("/register");
    await expect(page).toHaveURL("http://localhost:3000/", {
      timeout: 15000,
    });

    // 用户菜单：我的订单、退出登录；普通用户没有后台管理。
    await openUserMenu(page);
    await expect(
      page.getByRole("link", { name: "我的订单" }).last(),
    ).toHaveAttribute("href", "/orders");
    await expect(page.getByRole("link", { name: "后台管理" })).toHaveCount(0);

    const cookiesBeforeLogout = await page.context().cookies();

    // 登出：回到首页并显示未登录状态。
    await logoutViaMenu(page);
    await expect(page).toHaveURL("http://localhost:3000/", {
      timeout: 15000,
    });
    await expect(page.getByText(nickname)).toHaveCount(0);
    expect(await (await page.request.get("/api/auth/get-session")).json()).toBe(
      null,
    );

    // 登出后刷新仍保持未登录。
    await page.reload();
    await expect(
      page.getByRole("link", { name: "登录", exact: true }),
    ).toBeVisible();
    await expect(page.getByText(nickname)).toHaveCount(0);

    // 重放登出前的 Cookie 不能再恢复会话。
    const replayContext = await browser.newContext();
    await replayContext.addCookies(cookiesBeforeLogout);
    const replaySession = await (
      await replayContext.request.get("/api/auth/get-session")
    ).json();
    expect(replaySession).toBeNull();
    await replayContext.close();
  });

  test("重复邮箱被拒绝、登录失败统一提示、正确登录后刷新保持", async ({
    page,
  }) => {
    const email = uniqueEmail("login");
    const nickname = "登录测试员";

    // 先通过界面注册一个账号，再登出。
    await page.goto("/register");
    await page.getByLabel("昵称").fill(nickname);
    await page.getByLabel("邮箱").fill(email);
    await page.getByLabel("密码", { exact: true }).fill(PASSWORD);
    await page.getByLabel("确认密码").fill(PASSWORD);
    await page.getByRole("button", { name: "注册", exact: true }).click();
    await expect(page).toHaveURL("http://localhost:3000/", {
      timeout: 15000,
    });
    await expect(page.getByText(nickname).first()).toBeVisible();

    await logoutViaMenu(page);

    // 大小写不同的重复邮箱注册被拒绝。
    await page.goto("/register");
    await page.getByLabel("昵称").fill("重复用户");
    await page.getByLabel("邮箱").fill(email.toUpperCase());
    await page.getByLabel("密码", { exact: true }).fill(PASSWORD);
    await page.getByLabel("确认密码").fill(PASSWORD);
    await page.getByRole("button", { name: "注册", exact: true }).click();
    await expect(page.locator("#register-email-error")).toHaveText(
      "该邮箱已注册，请直接登录。",
    );
    await expect(page).toHaveURL(/\/register$/);

    // 错误密码与不存在的邮箱提示完全一致（每次都重新打开登录页，避免状态串扰）。
    const loginError = page.locator("form p[role=alert]");

    await page.goto("/login");
    await page.getByLabel("邮箱").fill(email);
    await page.getByLabel("密码").fill("wrong-password");
    await page.getByRole("button", { name: "登录", exact: true }).click();
    await expect(loginError).toHaveText("邮箱或密码错误");
    const wrongPasswordMessage = await loginError.innerText();

    await page.goto("/login");
    await page.getByLabel("邮箱").fill("no-such-user@example.com");
    await page.getByLabel("密码").fill(PASSWORD);
    await page.getByRole("button", { name: "登录", exact: true }).click();
    await expect(loginError).toHaveText("邮箱或密码错误");
    expect(await loginError.innerText()).toBe(wrongPasswordMessage);
    await expect(page).toHaveURL(/\/login$/);

    // 正确凭证登录（邮箱大写），刷新后仍保持登录。
    await page.goto("/login");
    await page.getByLabel("邮箱").fill(email.toUpperCase());
    await page.getByLabel("密码").fill(PASSWORD);
    await page.getByRole("button", { name: "登录", exact: true }).click();
    await expect(page).toHaveURL("http://localhost:3000/", {
      timeout: 15000,
    });
    await expect(page.getByText(nickname).first()).toBeVisible();

    await page.reload();
    await expect(page.getByText(nickname).first()).toBeVisible();
    await expect(
      page.getByRole("link", { name: "登录", exact: true }),
    ).toHaveCount(0);
  });

  for (const width of [360, 768, 1024, 1440]) {
    test(`宽度 ${width} 注册/登录页无横向滚动`, async ({ page }) => {
      await page.setViewportSize({ width, height: 900 });

      for (const path of ["/register", "/login"]) {
        await page.goto(path);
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
