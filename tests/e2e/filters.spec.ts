import { expect, test } from "@playwright/test";

test.describe("搜索与筛选（M1-04）", () => {
  test("按名称、产区、风味搜索并忽略首尾空格", async ({ page }) => {
    await page.goto("/products");

    await page.getByRole("searchbox", { name: "搜索" }).fill("  耶加雪菲  ");
    await page.getByRole("button", { name: "应用筛选" }).click();

    await expect(page).toHaveURL(/q=/);
    expect(new URL(page.url()).searchParams.get("q")?.trim()).toBe("耶加雪菲");
    await expect(page.getByRole("searchbox", { name: "搜索" })).toHaveValue("耶加雪菲");
    await expect(page.getByRole("article")).toHaveCount(1);
    await expect(
      page.getByRole("article", { name: "埃塞俄比亚 耶加雪菲 水洗" }),
    ).toBeVisible();

    await page.goto("/products");
    await page.getByRole("searchbox", { name: "搜索" }).fill("云南");
    await page.getByRole("button", { name: "应用筛选" }).click();
    await expect(page.getByRole("article")).toHaveCount(3);

    await page.goto("/products");
    await page.getByRole("searchbox", { name: "搜索" }).fill("黑巧克力");
    await page.getByRole("button", { name: "应用筛选" }).click();
    await expect(page.getByRole("article")).toHaveCount(3);
  });

  test("无结果时显示空状态并可清除筛选", async ({ page }) => {
    await page.goto("/products");

    await page.getByRole("searchbox", { name: "搜索" }).fill("不存在的风味");
    await page.getByRole("button", { name: "应用筛选" }).click();

    await expect(page.getByRole("article")).toHaveCount(0);
    await expect(page.getByText("没有找到符合条件的咖啡豆")).toBeVisible();
    await expect(
      page.getByText("没有找到与“不存在的风味”匹配的咖啡豆"),
    ).toBeVisible();

    await page.getByRole("link", { name: "清除全部筛选" }).first().click();
    await expect(page).toHaveURL(/\/products$/);
    await expect(page.getByRole("article")).toHaveCount(12);
  });

  test("烘焙度与产区可多选，组内为或，刷新后条件保留", async ({
    page,
  }) => {
    await page.goto("/products");

    await page.getByRole("checkbox", { name: "浅烘" }).check();
    await page.getByRole("checkbox", { name: "深烘" }).check();
    await page.getByRole("button", { name: "应用筛选" }).click();
    await expect(page).toHaveURL(/roast=LIGHT/);

    expect(
      new URL(page.url()).searchParams.getAll("roast"),
    ).toEqual(["LIGHT", "DARK"]);
    await expect(page.getByRole("article")).toHaveCount(8);

    await page.reload();
    await expect(page.getByRole("checkbox", { name: "浅烘" })).toBeChecked();
    await expect(page.getByRole("checkbox", { name: "深烘" })).toBeChecked();
    await expect(page.getByRole("article")).toHaveCount(8);

    await page.goto("/products");
    await page.getByRole("checkbox", { name: "云南" }).check();
    await page.getByRole("checkbox", { name: "哥伦比亚" }).check();
    await page.getByRole("button", { name: "应用筛选" }).click();
    await expect(page.getByRole("article")).toHaveCount(6);
  });

  test("价格档位单选生效", async ({ page }) => {
    await page.goto("/products");

    await page.getByRole("radio", { name: "60~99 元" }).check();
    await page.getByRole("button", { name: "应用筛选" }).click();
    await expect(page).toHaveURL(/price=MID/);

    expect(new URL(page.url()).searchParams.getAll("price")).toEqual(["MID"]);
    await expect(page.getByRole("article")).toHaveCount(4);
    await expect(
      page.getByRole("article", { name: "埃塞俄比亚 古吉 罕贝拉 日晒" }),
    ).toBeVisible();
    await expect(
      page.getByRole("article", { name: "哥伦比亚 娜玲珑 日晒" }),
    ).toHaveCount(0);

    await page.getByRole("radio", { name: "≥100 元" }).check();
    await page.getByRole("button", { name: "应用筛选" }).click();
    await expect(page).toHaveURL(/price=HIGH/);

    expect(new URL(page.url()).searchParams.getAll("price")).toEqual(["HIGH"]);
    await expect(page.getByRole("article")).toHaveCount(4);
    await expect(
      page.getByRole("article", { name: "哥伦比亚 娜玲珑 日晒" }),
    ).toBeVisible();
    await expect(
      page.getByRole("article", { name: "埃塞俄比亚 古吉 罕贝拉 日晒" }),
    ).toHaveCount(0);
  });

  test("未提交的勾选、输入与价格选择点击清除全部筛选后一并清空", async ({
    page,
  }) => {
    await page.goto("/products");

    await page.getByRole("checkbox", { name: "浅烘" }).check();
    await page.getByRole("checkbox", { name: "云南" }).check();
    await page.getByRole("radio", { name: "60~99 元" }).check();
    await page.getByRole("searchbox", { name: "搜索" }).fill("云南");

    await page.getByRole("link", { name: "清除全部筛选" }).first().click();

    await expect(page).toHaveURL(/\/products$/);
    await expect(page.getByRole("checkbox", { name: "浅烘" })).not.toBeChecked();
    await expect(page.getByRole("checkbox", { name: "云南" })).not.toBeChecked();
    await expect(page.getByRole("radio", { name: "不限" })).toBeChecked();
    await expect(page.getByRole("searchbox", { name: "搜索" })).toHaveValue("");
    await expect(page.getByRole("article")).toHaveCount(12);
  });

  test("跨组为且、搜索与筛选同时生效，清除全部恢复完整列表", async ({
    page,
  }) => {
    await page.goto("/products");

    await page.getByRole("searchbox", { name: "搜索" }).fill("埃塞俄比亚");
    await page.getByRole("checkbox", { name: "深烘" }).check();
    await page.getByRole("button", { name: "应用筛选" }).click();

    await expect(page.getByRole("article")).toHaveCount(1);
    await expect(
      page.getByRole("article", { name: "埃塞俄比亚 哈拉尔 日晒" }),
    ).toBeVisible();

    await page.getByRole("link", { name: "清除全部筛选" }).first().click();
    await expect(page).toHaveURL(/\/products$/);
    await expect(page.getByRole("article")).toHaveCount(12);
    await expect(page.getByRole("searchbox", { name: "搜索" })).toHaveValue("");
    await expect(page.getByRole("checkbox", { name: "深烘" })).not.toBeChecked();
    await expect(page.getByRole("radio", { name: "不限" })).toBeChecked();
  });

  test("筛选条件保留在 URL 中，可直接访问并忽略非法参数", async ({
    page,
  }) => {
    await page.goto("/products?roast=LIGHT&origin=%E4%BA%91%E5%8D%97");

    await expect(page.getByRole("checkbox", { name: "浅烘" })).toBeChecked();
    await expect(page.getByRole("checkbox", { name: "云南" })).toBeChecked();
    await expect(page.getByRole("article")).toHaveCount(1);
    await expect(
      page.getByRole("article", { name: "云南 保山 蜜处理" }),
    ).toBeVisible();

    await page.goto("/products?roast=INVALID&origin=%E7%81%AB%E6%98%9F&price=FREE");
    await expect(page.getByRole("article")).toHaveCount(12);
  });
});
