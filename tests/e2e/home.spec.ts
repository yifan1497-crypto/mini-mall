import { expect, test } from "@playwright/test";

test.describe("首页冒烟", () => {
  for (const width of [360, 768, 1024]) {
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
});
