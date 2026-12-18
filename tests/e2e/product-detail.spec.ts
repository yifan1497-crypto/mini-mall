import { expect, test } from "@playwright/test";

test.describe("商品详情（M1-05）", () => {
  test("展示完整商品属性、数量选择与加购按钮", async ({ page }) => {
    await page.goto("/products/ethiopia-yirgacheffe-washed");

    await expect(
      page.getByRole("heading", {
        level: 1,
        name: "埃塞俄比亚 耶加雪菲 水洗",
      }),
    ).toBeVisible();
    await expect(
      page.getByRole("img", {
        name: "埃塞俄比亚 耶加雪菲 水洗 咖啡豆主图",
      }),
    ).toBeVisible();
    await expect(page.getByText("¥58.00")).toBeVisible();
    await expect(page.getByText("有货", { exact: true })).toBeVisible();

    for (const label of ["产区", "处理法", "烘焙度", "规格", "风味"]) {
      await expect(page.getByText(label, { exact: true })).toBeVisible();
    }
    await expect(page.locator("dd", { hasText: "埃塞俄比亚" })).toBeVisible();
    await expect(page.locator("dd", { hasText: "水洗" })).toBeVisible();
    await expect(page.locator("dd", { hasText: "浅烘" })).toBeVisible();
    await expect(page.locator("dd", { hasText: "200g" })).toBeVisible();
    for (const tag of ["茉莉花", "柑橘", "红茶"]) {
      await expect(page.getByText(tag, { exact: true })).toBeVisible();
    }
    await expect(page.getByText(/耶加雪菲高海拔产区/)).toBeVisible();

    const quantity = page.getByLabel("数量");
    await expect(quantity).toBeEnabled();
    await expect(quantity).toHaveValue("1");
    await expect(quantity.locator("option")).toHaveCount(24);
    await quantity.selectOption("5");
    await expect(quantity).toHaveValue("5");

    const addToCart = page.getByRole("button", { name: "加入购物车" });
    await expect(addToCart).toBeVisible();
    await expect(addToCart).toBeEnabled();
  });

  test("低库存商品数量上限为库存数", async ({ page }) => {
    await page.goto("/products/ethiopia-sidamo-honey");

    await expect(page.getByText("仅剩 3 件", { exact: true })).toBeVisible();
    const quantity = page.getByLabel("数量");
    await expect(quantity).toBeEnabled();
    await expect(quantity.locator("option")).toHaveCount(3);
    await expect(quantity.locator("option").last()).toHaveAttribute(
      "value",
      "3",
    );
    await quantity.selectOption("3");
    await expect(quantity).toHaveValue("3");
  });

  test("售罄商品：按钮禁用并显示售罄，数量不可选", async ({ page }) => {
    await page.goto("/products/colombia-narino-natural");

    const soldOutButton = page.getByRole("button", { name: "售罄" });
    await expect(soldOutButton).toBeVisible();
    await expect(soldOutButton).toBeDisabled();

    const quantity = page.getByLabel("数量");
    await expect(quantity).toBeDisabled();
    await expect(quantity.locator("option")).toHaveCount(1);
    await expect(quantity.locator("option")).toHaveText("—");
  });

  test("首页精选卡片可进入详情", async ({ page }) => {
    await page.goto("/");
    const featured = page.getByRole("region", { name: "精选咖啡豆" });
    await featured
      .getByRole("link", { name: "埃塞俄比亚 耶加雪菲 水洗" })
      .click();

    await expect(page).toHaveURL(/\/products\/ethiopia-yirgacheffe-washed$/);
    await expect(
      page.getByRole("heading", {
        level: 1,
        name: "埃塞俄比亚 耶加雪菲 水洗",
      }),
    ).toBeVisible();
  });

  test("从列表卡片进入详情并可返回列表", async ({ page }) => {
    await page.goto("/products");
    await page
      .getByRole("article", { name: "云南 保山 蜜处理" })
      .getByRole("link", { name: "云南 保山 蜜处理" })
      .click();

    await expect(page).toHaveURL(/\/products\/yunnan-baoshan-honey$/);
    await expect(
      page.getByRole("heading", { level: 1, name: "云南 保山 蜜处理" }),
    ).toBeVisible();

    await page.getByRole("link", { name: "返回全部咖啡豆" }).click();
    await expect(page).toHaveURL(/\/products$/);
    await expect(
      page.getByRole("heading", { level: 1, name: "全部咖啡豆" }),
    ).toBeVisible();
  });

  test("不存在或下架的商品返回 404", async ({ page }) => {
    const response = await page.goto("/products/does-not-exist");
    expect(response?.status()).toBe(404);
  });

  for (const width of [360, 768, 1024, 1440]) {
    test(`宽度 ${width} 详情页无横向滚动`, async ({ page }) => {
      await page.setViewportSize({ width, height: 900 });
      await page.goto("/products/ethiopia-yirgacheffe-washed");

      await expect(
        page.getByRole("heading", { level: 1, name: "埃塞俄比亚 耶加雪菲 水洗" }),
      ).toBeVisible();

      const hasHorizontalOverflow = await page.evaluate(
        () =>
          document.documentElement.scrollWidth >
          document.documentElement.clientWidth,
      );
      expect(hasHorizontalOverflow).toBe(false);
    });
  }
});
