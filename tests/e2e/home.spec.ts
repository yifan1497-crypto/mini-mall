import { expect, test } from "@playwright/test";

test.describe("首页冒烟", () => {
  for (const width of [360, 768, 1024, 1440]) {
    test(`宽度 ${width} 无横向滚动且品牌区可见`, async ({ page }) => {
      await page.setViewportSize({ width, height: 900 });
      await page.goto("/");

      await expect(
        page.getByRole("heading", { level: 1 }),
      ).toContainText("少量、精选");
      await expect(page.getByRole("banner")).toBeVisible();
      await expect(page.getByRole("contentinfo")).toBeVisible();

      const hasHorizontalOverflow = await page.evaluate(
        () =>
          document.documentElement.scrollWidth >
          document.documentElement.clientWidth,
      );
      expect(hasHorizontalOverflow).toBe(false);
    });
  }

  test("主要导航与 CTA 指向预期路由", async ({ page }) => {
    await page.goto("/");

    await expect(page.getByRole("link", { name: "商品", exact: true }).first()).toHaveAttribute(
      "href",
      "/products",
    );
    await expect(
      page.getByRole("link", { name: "浏览咖啡豆" }),
    ).toHaveAttribute("href", "/products");
    await expect(page.getByRole("link", { name: "登录" })).toHaveAttribute(
      "href",
      "/login",
    );
  });

  test("首页展示 3~4 款精选商品并可进入详情", async ({ page }) => {
    await page.goto("/");

    const featured = page.getByRole("region", { name: "精选咖啡豆" });
    await expect(featured).toBeVisible();

    const productLinks = featured.locator('a[href^="/products/"]');
    const linkCount = await productLinks.count();
    expect(linkCount).toBeGreaterThanOrEqual(3);
    expect(linkCount).toBeLessThanOrEqual(4);

    for (let index = 0; index < linkCount; index += 1) {
      const link = productLinks.nth(index);
      await expect(link).toHaveAttribute("href", /^\/products\/[a-z0-9-]+$/);
      await expect(link).toBeVisible();
    }

    const cards = featured.getByRole("heading", { level: 3 });
    await expect(cards).toHaveCount(linkCount);
    await expect(featured.getByText(/^¥\d+\.\d{2}$/).first()).toBeVisible();
  });

  test("首页展示品牌故事与商品列表入口", async ({ page }) => {
    await page.goto("/");

    const story = page.getByRole("region", { name: /少量、精选/ });
    await expect(story).toBeVisible();
    await expect(
      story.getByRole("link", { name: "开始挑选" }),
    ).toHaveAttribute("href", "/products");
  });
});
