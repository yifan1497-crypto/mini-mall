import { expect, test } from "@playwright/test";

test.describe("M1 顾客浏览闭环", () => {
  test("首页 → 列表 → 搜索筛选 → 详情 → 售罄", async ({ page }) => {
    // 首页：品牌区、精选商品与商品列表入口
    await page.goto("/");
    await expect(page.getByRole("heading", { level: 1 })).toContainText(
      "少量、精选",
    );
    const featured = page.getByRole("region", { name: "精选咖啡豆" });
    const featuredCount = await featured.locator('a[href^="/products/"]').count();
    expect(featuredCount).toBeGreaterThanOrEqual(3);
    expect(featuredCount).toBeLessThanOrEqual(4);

    await page.getByRole("link", { name: "浏览咖啡豆" }).click();
    await expect(page).toHaveURL(/\/products$/);
    await expect(
      page.getByRole("heading", { level: 1, name: "全部咖啡豆" }),
    ).toBeVisible();
    await expect(page.getByRole("article")).toHaveCount(12);

    // 搜索与筛选组合：云南 + 浅烘
    await page.getByRole("searchbox", { name: "搜索" }).fill("云南");
    await page.getByRole("checkbox", { name: "浅烘" }).check();
    await page.getByRole("button", { name: "应用筛选" }).click();
    await expect(page.getByRole("article")).toHaveCount(1);
    const yunnanCard = page.getByRole("article", { name: "云南 保山 蜜处理" });
    await expect(yunnanCard).toBeVisible();

    // 进入详情
    await yunnanCard
      .getByRole("link", { name: "云南 保山 蜜处理" })
      .click();
    await expect(page).toHaveURL(/\/products\/yunnan-baoshan-honey$/);
    await expect(
      page.getByRole("heading", { level: 1, name: "云南 保山 蜜处理" }),
    ).toBeVisible();
    for (const label of ["产区", "处理法", "烘焙度", "规格", "风味"]) {
      await expect(page.getByText(label, { exact: true })).toBeVisible();
    }
    const quantity = page.getByLabel("数量");
    await quantity.selectOption("2");
    await expect(quantity).toHaveValue("2");
    await expect(
      page.getByRole("button", { name: "加入购物车" }),
    ).toBeDisabled();

    // 返回列表并查看售罄商品
    await page.getByRole("link", { name: "返回全部咖啡豆" }).click();
    await expect(page).toHaveURL(/\/products$/);
    await expect(page.getByRole("article")).toHaveCount(12);

    const soldOutCard = page.getByRole("article", {
      name: "哥伦比亚 娜玲珑 日晒",
    });
    await expect(soldOutCard.getByText("售罄", { exact: true })).toBeVisible();
    await soldOutCard
      .getByRole("link", { name: "哥伦比亚 娜玲珑 日晒" })
      .click();
    await expect(page).toHaveURL(/\/products\/colombia-narino-natural$/);
    await expect(
      page.getByRole("heading", { level: 1, name: "哥伦比亚 娜玲珑 日晒" }),
    ).toBeVisible();
    await expect(page.getByRole("button", { name: "售罄" })).toBeDisabled();
    await expect(page.getByLabel("数量")).toBeDisabled();
  });
});
