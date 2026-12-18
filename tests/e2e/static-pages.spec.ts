import { expect, test } from "@playwright/test";

test.describe("静态页、404 与页脚（M1-06）", () => {
  test("页脚包含关于、隐私说明、虚构邮箱与版权且可访问", async ({
    page,
  }) => {
    await page.goto("/");

    const footer = page.getByRole("contentinfo");
    await expect(footer).toBeVisible();

    const aboutLink = footer.getByRole("link", { name: "关于" });
    await expect(aboutLink).toHaveAttribute("href", "/about");
    const privacyLink = footer.getByRole("link", { name: "隐私与演示说明" });
    await expect(privacyLink).toHaveAttribute("href", "/privacy");
    await expect(
      footer.getByRole("link", { name: "hello@minimall.example" }),
    ).toHaveAttribute("href", "mailto:hello@minimall.example");
    await expect(footer.getByText(/© 2026 Mini Mall Coffee/)).toBeVisible();

    await aboutLink.click();
    await expect(page).toHaveURL(/\/about$/);
    await expect(
      page.getByRole("heading", { level: 1, name: "关于 Mini Mall Coffee" }),
    ).toBeVisible();
    await expect(page.locator("form")).toHaveCount(0);

    await page
      .getByRole("contentinfo")
      .getByRole("link", { name: "隐私与演示说明" })
      .click();
    await expect(page).toHaveURL(/\/privacy$/);
    await expect(
      page.getByRole("heading", { level: 1, name: "隐私与演示说明" }),
    ).toBeVisible();
    await expect(page.locator("form")).toHaveCount(0);
  });

  test("隐私与演示说明列出演示性质、信息范围、不收集支付卡与数据可能重置", async ({
    page,
  }) => {
    await page.goto("/privacy");

    await expect(
      page.getByRole("heading", { name: "这是一个学习演示项目" }),
    ).toBeVisible();
    await expect(
      page.getByRole("heading", { name: "我们收集哪些信息" }),
    ).toBeVisible();
    await expect(page.getByText(/收货人姓名、手机号与收货地址/)).toBeVisible();
    await expect(
      page.getByRole("heading", {
        name: "不收集支付卡信息",
        exact: true,
      }),
    ).toBeVisible();
    await expect(page.getByText(/不会要求或收集任何银行卡号/)).toBeVisible();
    await expect(
      page.getByRole("heading", { name: "数据可能被重置" }),
    ).toBeVisible();
    await expect(page.getByText(/可能被清空或重置/)).toBeVisible();
  });

  test("未知路径返回 404 并提供返回首页与商品列表入口", async ({ page }) => {
    const response = await page.goto("/this-page-does-not-exist");
    expect(response?.status()).toBe(404);

    await expect(
      page.getByRole("heading", { level: 1, name: "页面未找到" }),
    ).toBeVisible();
    await expect(page.getByRole("link", { name: "返回首页" })).toHaveAttribute(
      "href",
      "/",
    );
    await expect(page.getByRole("link", { name: "浏览咖啡豆" })).toHaveAttribute(
      "href",
      "/products",
    );

    await page.getByRole("link", { name: "返回首页" }).click();
    await expect(page).toHaveURL(/\/$/);
    await expect(
      page.getByRole("heading", { level: 1 }),
    ).toContainText("少量、精选");
  });

  test("不存在或下架的商品展示自定义 404 页面", async ({ page }) => {
    const response = await page.goto("/products/no-such-coffee");
    expect(response?.status()).toBe(404);
    await expect(
      page.getByRole("heading", { level: 1, name: "页面未找到" }),
    ).toBeVisible();
    await expect(page.getByRole("link", { name: "浏览咖啡豆" })).toBeVisible();
  });

  for (const width of [360, 768, 1024, 1440]) {
    test(`宽度 ${width} 下静态页与 404 无横向滚动`, async ({ page }) => {
      await page.setViewportSize({ width, height: 900 });

      for (const path of ["/about", "/privacy", "/this-page-does-not-exist"]) {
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
