import { expect, test, type Page } from "@playwright/test";

async function expectNoHorizontalOverflow(page: Page, label: string) {
  const overflow = await page.evaluate(
    () =>
      document.documentElement.scrollWidth >
      document.documentElement.clientWidth,
  );
  expect(overflow, `${label} 出现横向溢出`).toBe(false);
}

async function expectMinTouchHeight(
  page: Page,
  locator: ReturnType<Page["locator"]>,
  label: string,
) {
  const box = await locator.boundingBox();
  expect(box, `${label} 不可见`).not.toBeNull();
  expect(box!.height, `${label} 触控高度不足 44px`).toBeGreaterThanOrEqual(44);
}

test.describe("响应式与导航打磨（M4-01）", () => {
  test("移动端导航默认折叠，展开后触控可跳转且无横向溢出", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 360, height: 800 });
    await page.goto("/");

    // 桌面导航隐藏；移动端菜单默认折叠。
    await expect(
      page.getByRole("navigation", { name: "主导航" }),
    ).toBeHidden();
    const toggle = page.locator("summary", { hasText: "导航菜单" });
    await expect(toggle).toBeVisible();
    await expect(
      page.getByRole("navigation", { name: "移动端导航" }),
    ).toBeHidden();

    await expectMinTouchHeight(page, toggle, "移动端导航开关");
    const cartLink = page.getByRole("link", { name: /购物车，\d+ 件商品/ });
    await expectMinTouchHeight(page, cartLink, "购物车入口");
    await expect(
      page.getByRole("link", { name: "登录", exact: true }),
    ).toBeVisible();
    await expectMinTouchHeight(
      page,
      page.getByRole("link", { name: "登录", exact: true }),
      "登录按钮",
    );
    await expectNoHorizontalOverflow(page, "360px 首页");

    await toggle.click();
    const mobileNav = page.getByRole("navigation", {
      name: "移动端导航",
    });
    await expect(mobileNav).toBeVisible();
    const productsLink = mobileNav.getByRole("link", { name: "商品" });
    await expectMinTouchHeight(page, productsLink, "移动端商品导航");
    await expectNoHorizontalOverflow(page, "360px 首页展开导航");

    await productsLink.click();
    await expect(page).toHaveURL(/\/products$/);
    await expect(
      page.getByRole("heading", { level: 1, name: "全部咖啡豆" }),
    ).toBeVisible();
  });

  test("移动端筛选默认折叠，展开可搜索筛选并在提交后收起", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 360, height: 800 });
    await page.goto("/products");

    const toggle = page.getByRole("button", { name: "筛选与搜索" });
    const panel = page.locator("#product-filters-panel");
    await expect(toggle).toBeVisible();
    await expect(toggle).toHaveAttribute("aria-expanded", "false");
    await expect(panel).toBeHidden();
    await expectMinTouchHeight(page, toggle, "筛选折叠按钮");
    await expectNoHorizontalOverflow(page, "360px 商品列表（收起）");

    await toggle.click();
    await expect(toggle).toHaveAttribute("aria-expanded", "true");
    await expect(panel).toBeVisible();
    const search = panel.getByLabel("搜索");
    await expect(search).toBeVisible();
    await expectMinTouchHeight(page, search, "搜索输入框");
    const roastLabel = panel.locator("label", { hasText: "浅烘" });
    await expectMinTouchHeight(page, roastLabel, "烘焙度选项");

    // 展开状态下 360px 仍无横向溢出。
    await expectNoHorizontalOverflow(page, "360px 商品列表（展开）");

    await search.fill("耶加雪菲");
    await Promise.all([
      page.waitForURL(/\/products\?q=/),
      page.getByRole("button", { name: "应用筛选" }).click(),
    ]);
    await expect(page).toHaveURL(/\/products\?q=/);
    await expect(page.locator("#product-filters-panel")).toBeHidden();
    await expect(page.getByRole("article")).toHaveCount(1);

    // 再次展开并清除全部筛选，恢复 12 款且面板收起。
    await page.getByRole("button", { name: "筛选与搜索" }).click();
    await expect(page.locator("#product-filters-panel")).toBeVisible();
    await Promise.all([
      page.waitForURL(/\/products$/),
      page.getByRole("link", { name: "清除全部筛选" }).click(),
    ]);
    await expect(page.getByRole("article")).toHaveCount(12);
    await expect(page.locator("#product-filters-panel")).toBeHidden();
  });

  test("移动端核心操作（商品详情加购）触控高度与布局正常", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 360, height: 800 });
    await page.goto("/products/ethiopia-yirgacheffe-washed");

    await expect(
      page.getByRole("heading", { level: 1, name: "埃塞俄比亚 耶加雪菲 水洗" }),
    ).toBeVisible();
    const quantitySelect = page.getByLabel("数量");
    const addButton = page.getByRole("button", { name: "加入购物车" });
    await expectMinTouchHeight(page, quantitySelect, "数量选择");
    await expectMinTouchHeight(page, addButton, "加入购物车按钮");
    await expectNoHorizontalOverflow(page, "360px 商品详情");
  });

  test("桌面 1440px 使用主导航并隐藏移动端折叠菜单", async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto("/");

    await expect(
      page.getByRole("navigation", { name: "主导航" }),
    ).toBeVisible();
    await expect(page.locator("summary", { hasText: "导航菜单" })).toBeHidden();
    await expectNoHorizontalOverflow(page, "1440px 首页");

    for (const path of [
      "/products",
      "/products/ethiopia-yirgacheffe-washed",
      "/about",
      "/privacy",
    ]) {
      await page.goto(path);
      await expectNoHorizontalOverflow(page, `1440px ${path}`);
    }
  });
});
