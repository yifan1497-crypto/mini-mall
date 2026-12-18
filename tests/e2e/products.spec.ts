import { expect, test } from "@playwright/test";

test.describe("商品列表与卡片（M1-03）", () => {
  for (const width of [360, 768, 1024, 1440]) {
    test(`宽度 ${width} 展示 12 款商品且无横向滚动`, async ({ page }) => {
      await page.setViewportSize({ width, height: 900 });
      await page.goto("/products");

      await expect(
        page.getByRole("heading", { level: 1, name: "全部咖啡豆" }),
      ).toBeVisible();
      await expect(page.getByRole("article")).toHaveCount(12);

      const hasHorizontalOverflow = await page.evaluate(
        () =>
          document.documentElement.scrollWidth >
          document.documentElement.clientWidth,
      );
      expect(hasHorizontalOverflow).toBe(false);
    });
  }

  test("卡片展示主图、名称、产区、烘焙度、风味、价格与库存状态", async ({
    page,
  }) => {
    await page.goto("/products");

    const soldOut = page.getByRole("article", { name: "哥伦比亚 娜玲珑 日晒" });
    await expect(soldOut.getByRole("img")).toHaveAttribute(
      "alt",
      "哥伦比亚 娜玲珑 日晒 咖啡豆主图",
    );
    await expect(soldOut.getByText("哥伦比亚", { exact: true })).toBeVisible();
    await expect(soldOut.getByText("深烘", { exact: true })).toBeVisible();
    await expect(
      soldOut.getByText("李子 · 黑巧克力 · 香草"),
    ).toBeVisible();
    await expect(soldOut.getByText("¥128.00")).toBeVisible();
    await expect(soldOut.getByText("售罄", { exact: true })).toBeVisible();
    await expect(soldOut.getByRole("link")).toHaveAttribute(
      "href",
      "/products/colombia-narino-natural",
    );
  });

  test("库存三态文案正确：有货 / 仅剩 N 件 / 售罄", async ({ page }) => {
    await page.goto("/products");

    const inStock = page.getByRole("article", { name: "埃塞俄比亚 耶加雪菲 水洗" });
    await expect(inStock.getByText("有货", { exact: true })).toBeVisible();

    const lowStockThree = page.getByRole("article", { name: "埃塞俄比亚 西达摩 蜜处理" });
    await expect(
      lowStockThree.getByText("仅剩 3 件", { exact: true }),
    ).toBeVisible();

    const lowStockFive = page.getByRole("article", { name: "云南 普洱 日晒" });
    await expect(
      lowStockFive.getByText("仅剩 5 件", { exact: true }),
    ).toBeVisible();

    const soldOut = page.getByRole("article", { name: "哥伦比亚 娜玲珑 日晒" });
    await expect(soldOut.getByText("售罄", { exact: true })).toBeVisible();
  });

  test("首页商品入口可跳转到列表页", async ({ page }) => {
    await page.goto("/");
    await page.getByRole("link", { name: "浏览咖啡豆" }).click();

    await expect(page).toHaveURL(/\/products$/);
    await expect(
      page.getByRole("heading", { level: 1, name: "全部咖啡豆" }),
    ).toBeVisible();
  });
});
