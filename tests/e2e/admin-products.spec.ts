import { expect, test, type Page } from "@playwright/test";
import { getSql, getUserIdByEmail } from "../support/e2e-db";

const BASE_URL = "http://localhost:3000";
const PASSWORD = "password123";

function uniqueEmail(label: string): string {
  return `e2e-m502-${label}-${Date.now()}-${Math.random()
    .toString(36)
    .slice(2, 8)}@example.com`;
}

async function waitForReact(page: Page, selector: string) {
  await page.waitForFunction((sel) => {
    const element = document.querySelector(sel);
    return Boolean(
      element && Object.keys(element).some((key) => key.startsWith("__react")),
    );
  }, selector);
}

async function createAdminUser(page: Page, label: string) {
  const sql = getSql();
  const email = uniqueEmail(label);
  await page.goto("/register");
  await expect(page.getByRole("heading", { name: "创建账号" })).toBeVisible();
  await waitForReact(page, 'form[aria-label="注册表单"] button[type="submit"]');
  await page.getByLabel("昵称").fill("商品管理测试员");
  await page.getByLabel("邮箱").fill(email);
  await page.getByLabel("密码", { exact: true }).fill(PASSWORD);
  await page.getByLabel("确认密码").fill(PASSWORD);
  await page.getByRole("button", { name: "注册", exact: true }).click();
  await expect(page).toHaveURL(`${BASE_URL}/`, { timeout: 15000 });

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
  await sql`DELETE FROM "Order" WHERE "userId" = ${userId}`;
  await sql`DELETE FROM "CartItem" WHERE "userId" = ${userId}`;
  await sql`DELETE FROM "Session" WHERE "userId" = ${userId}`;
  await sql`DELETE FROM "Account" WHERE "userId" = ${userId}`;
  await sql`DELETE FROM "User" WHERE id = ${userId}`;
}

async function insertTempProduct(
  sql: ReturnType<typeof getSql>,
  input: {
    id: string;
    slug: string;
    name: string;
    origin: string;
    roast: "LIGHT" | "MEDIUM" | "DARK";
    isActive: boolean;
    priceCents?: number;
    stock?: number;
  },
) {
  await sql`
    INSERT INTO "Product" (
      id, slug, name, origin, process, roast, "flavorTags",
      "weightGrams", "priceCents", stock, description, "imageUrl",
      "isActive", "isFeatured", "createdAt", "updatedAt"
    )
    VALUES (
      ${input.id}, ${input.slug}, ${input.name}, ${input.origin},
      ${"WASHED"}::"ProcessMethod", ${input.roast}::"RoastLevel",
      ARRAY['测试风味']::text[], 200, ${input.priceCents ?? 5000},
      ${input.stock ?? 10}, ${"后台商品列表测试用临时商品。"},
      ${"/images/products/yunnan-baoshan-honey.webp"},
      ${input.isActive}, false, NOW(), NOW()
    )
  `;
}

async function deleteTempProducts(
  sql: ReturnType<typeof getSql>,
  ids: string[],
) {
  if (ids.length > 0) {
    await sql`DELETE FROM "Product" WHERE id = ANY(${ids})`;
  }
}

async function fillAndSubmitFilters(
  page: Page,
  input: { q?: string; status?: "ALL" | "ACTIVE" | "INACTIVE"; roast?: string },
) {
  if (input.q !== undefined) {
    await page.getByLabel("搜索名称或产区").fill(input.q);
  }
  if (input.status !== undefined) {
    await page.getByLabel("上下架状态").selectOption(input.status);
  }
  if (input.roast !== undefined) {
    await page.getByLabel("烘焙度").selectOption(input.roast);
  }
  await Promise.all([
    page.waitForURL((url) => {
      if (url.pathname !== "/admin/products") {
        return false;
      }
      if (
        input.q !== undefined &&
        url.searchParams.get("q") !== (input.q.trim() || null)
      ) {
        return false;
      }
      if (
        input.status !== undefined &&
        url.searchParams.get("status") !==
          (input.status === "ALL" ? null : input.status)
      ) {
        return false;
      }
      if (
        input.roast !== undefined &&
        url.searchParams.get("roast") !== (input.roast || null)
      ) {
        return false;
      }
      return true;
    }),
    page.getByRole("button", { name: "筛选", exact: true }).click(),
  ]);
}

function tableRows(page: Page) {
  return page.locator('table[aria-label="商品列表"] tbody tr');
}

test.describe("后台商品列表（M5-02）", () => {
  test.describe.configure({ timeout: 120_000 });

  test("展示表格字段、上下架状态与新增入口，平板/桌面无横向溢出", async ({
    page,
  }) => {
    const sql = getSql();
    const userId = await createAdminUser(page, "table");

    try {
      await page.goto("/admin/products");
      await expect(
        page.getByRole("heading", { level: 1, name: "商品管理" }),
      ).toBeVisible();
      await expect(
        page.getByRole("table", { name: "商品列表" }),
      ).toBeVisible();

      const createLink = page.getByRole("link", { name: "新增商品" });
      await expect(createLink).toHaveAttribute("href", "/admin/products/new");

      // 搜索定位到种子商品，避免其他并行测试创建的临时商品影响默认排序分页。
      await page.goto(
        `/admin/products?q=${encodeURIComponent("耶加雪菲")}`,
      );
      const headers = page.getByRole("columnheader");
      await expect(headers).toHaveText([
        "图片",
        "名称",
        "产区",
        "烘焙度",
        "价格",
        "库存",
        "状态",
        "更新时间",
        "操作",
      ]);

      const row = page.getByRole("row", {
        name: /埃塞俄比亚 耶加雪菲 水洗/,
      });
      await expect(row).toBeVisible();
      await expect(
        row.getByRole("img", { name: "埃塞俄比亚 耶加雪菲 水洗 咖啡豆主图" }),
      ).toBeVisible();
      await expect(row).toContainText("埃塞俄比亚");
      await expect(row).toContainText("浅烘");
      await expect(row).toContainText("¥58.00");
      await expect(row).toContainText("24");
      await expect(row).toContainText("已上架");
      await expect(row).toContainText(/\d{4}-\d{2}-\d{2} \d{2}:\d{2}/);
      await expect(
        row.getByRole("link", {
          name: "编辑 埃塞俄比亚 耶加雪菲 水洗",
        }),
      ).toHaveAttribute("href", /^\/admin\/products\/[^/]+\/edit$/);

      // 平板与桌面宽度下页面无横向溢出（表格容器内部可滚动）。
      for (const width of [768, 1024, 1440]) {
        await page.setViewportSize({ width, height: 900 });
        const overflow = await page.evaluate(
          () =>
            document.documentElement.scrollWidth >
            document.documentElement.clientWidth,
        );
        expect(overflow, `${width}px 后台商品列表横向溢出`).toBe(false);
        await expect(
          page.getByRole("heading", { level: 1, name: "商品管理" }),
        ).toBeVisible();
      }

      await createLink.click();
      await expect(page).toHaveURL(`${BASE_URL}/admin/products/new`);
      await expect(
        page.getByRole("heading", { level: 1, name: "新增商品" }),
      ).toBeVisible();
      await page.getByRole("link", { name: "取消" }).click();
      await expect(page).toHaveURL(`${BASE_URL}/admin/products`);
    } finally {
      await deleteTestUser(sql, userId);
    }
  });

  test("按名称/产区搜索，按状态与烘焙度筛选，URL 保留条件并可重置", async ({
    page,
  }) => {
    const sql = getSql();
    const stamp = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
    const tempId = `e2e-m502-filter-${stamp}`;
    const tempName = `管理筛选测试豆 ${stamp}`;
    const tempOrigin = `测试产区${stamp}`;
    const userId = await createAdminUser(page, "filter");
    let productCreated = false;

    try {
      await insertTempProduct(sql, {
        id: tempId,
        slug: `e2e-m502-filter-${stamp}`,
        name: tempName,
        origin: tempOrigin,
        roast: "DARK",
        isActive: false,
        priceCents: 8800,
        stock: 7,
      });
      productCreated = true;

      await page.goto("/admin/products");

      // 按名称搜索：只命中临时商品，并展示其全部列信息。
      await fillAndSubmitFilters(page, { q: "管理筛选测试豆" });
      await expect(page).toHaveURL(/\/admin\/products\?q=/);
      await expect(tableRows(page)).toHaveCount(1);
      const row = tableRows(page).first();
      await expect(row).toContainText(tempName);
      await expect(row).toContainText(tempOrigin);
      await expect(row).toContainText("深烘");
      await expect(row).toContainText("¥88.00");
      await expect(row).toContainText("7");
      await expect(row).toContainText("已下架");

      // 刷新后筛选条件仍保留。
      await page.reload();
      await expect(page.getByLabel("搜索名称或产区")).toHaveValue(
        "管理筛选测试豆",
      );
      await expect(tableRows(page)).toHaveCount(1);

      // 按产区搜索。
      await fillAndSubmitFilters(page, { q: tempOrigin });
      await expect(tableRows(page)).toHaveCount(1);
      await expect(tableRows(page).first()).toContainText(tempName);

      // 组合状态 = 已下架 + 烘焙度 = 深烘。
      await page.goto("/admin/products");
      await fillAndSubmitFilters(page, {
        q: "管理筛选测试豆",
        status: "INACTIVE",
        roast: "DARK",
      });
      const url = new URL(page.url());
      expect(url.searchParams.get("q")).toBe("管理筛选测试豆");
      expect(url.searchParams.get("status")).toBe("INACTIVE");
      expect(url.searchParams.get("roast")).toBe("DARK");
      await expect(tableRows(page)).toHaveCount(1);
      await expect(page.getByLabel("上下架状态")).toHaveValue("INACTIVE");
      await expect(page.getByLabel("烘焙度")).toHaveValue("DARK");

      // 状态改为已上架后无结果，显示空状态。
      await fillAndSubmitFilters(page, { status: "ACTIVE" });
      const activeUrl = new URL(page.url());
      expect(activeUrl.searchParams.get("q")).toBe("管理筛选测试豆");
      expect(activeUrl.searchParams.get("roast")).toBe("DARK");
      await expect(tableRows(page)).toHaveCount(0);
      await expect(
        page.getByText("没有找到符合条件的商品"),
      ).toBeVisible();

      // 重置回完整列表。
      await Promise.all([
        page.waitForURL(
          (resetUrl) =>
            resetUrl.pathname === "/admin/products" && resetUrl.search === "",
        ),
        page.getByRole("link", { name: "重置筛选" }).click(),
      ]);
      await expect(page).toHaveURL(`${BASE_URL}/admin/products`);
      await expect(page.getByLabel("搜索名称或产区")).toHaveValue("");
      await expect(page.getByLabel("上下架状态")).toHaveValue("ALL");
      await expect(page.getByLabel("烘焙度")).toHaveValue("");
      await expect(tableRows(page).first()).toBeVisible();

      // 非法筛选参数被忽略并回退默认。
      await page.goto(
        "/admin/products?status=HACK&roast=EXTRA_DARK&page=abc",
      );
      await expect(page.getByLabel("搜索名称或产区")).toHaveValue("");
      await expect(page.getByLabel("上下架状态")).toHaveValue("ALL");
      await expect(page.getByLabel("烘焙度")).toHaveValue("");
      await expect(tableRows(page).first()).toBeVisible();
    } finally {
      if (productCreated) {
        await deleteTempProducts(sql, [tempId]);
      }
      await deleteTestUser(sql, userId);
    }
  });

  test("每页 20 条分页，翻页保留筛选条件，页码越界收敛到末页", async ({
    page,
  }) => {
    const sql = getSql();
    const stamp = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
    const prefix = `分页测试豆${stamp}`;
    const ids: string[] = [];
    const userId = await createAdminUser(page, "page");

    try {
      for (let index = 1; index <= 25; index += 1) {
        const id = `e2e-m502-page-${stamp}-${String(index).padStart(2, "0")}`;
        ids.push(id);
        await insertTempProduct(sql, {
          id,
          slug: id,
          name: `${prefix} ${String(index).padStart(2, "0")}`,
          origin: "云南",
          roast: "LIGHT",
          isActive: false,
        });
      }

      const filteredPath = `/admin/products?q=${encodeURIComponent(prefix)}&status=INACTIVE`;
      await page.goto(filteredPath);
      await expect(page.getByRole("heading", { name: "商品管理" })).toBeVisible();
      await expect(tableRows(page)).toHaveCount(20);
      await expect(
        page.getByText("共 25 件商品，当前显示第 1-20 件"),
      ).toBeVisible();
      const pagination = page.getByRole("navigation", { name: "分页" });
      await expect(pagination).toContainText("第 1 / 2 页");
      await expect(pagination.getByRole("button", { name: "上一页" })).toBeVisible();
      await expect(pagination.getByRole("button", { name: "上一页" })).toBeDisabled();

      // 下一页保留 q 与 status，只显示剩余 5 条。
      await pagination.getByRole("link", { name: "下一页" }).click();
      await expect(page).toHaveURL(/page=2/);
      const page2Url = new URL(page.url());
      expect(page2Url.searchParams.get("q")).toBe(prefix);
      expect(page2Url.searchParams.get("status")).toBe("INACTIVE");
      await expect(tableRows(page)).toHaveCount(5);
      await expect(
        page.getByText("共 25 件商品，当前显示第 21-25 件"),
      ).toBeVisible();
      await expect(pagination).toContainText("第 2 / 2 页");

      // 上一页回到第 1 页且仍保留筛选条件。
      await Promise.all([
        page.waitForURL(
          (prevUrl) =>
            prevUrl.pathname === "/admin/products" &&
            prevUrl.searchParams.get("q") === prefix &&
            prevUrl.searchParams.get("status") === "INACTIVE" &&
            !prevUrl.searchParams.has("page"),
        ),
        pagination.getByRole("link", { name: "上一页" }).click(),
      ]);
      expect(new URL(page.url()).searchParams.get("page")).toBeNull();
      await expect(tableRows(page)).toHaveCount(20);

      // 越界页码收敛到末页而不是显示空表。
      await page.goto(`${filteredPath}&page=99`);
      await expect(tableRows(page)).toHaveCount(5);
      await expect(pagination).toContainText("第 2 / 2 页");
      await expect(
        page.getByText("共 25 件商品，当前显示第 21-25 件"),
      ).toBeVisible();
    } finally {
      await deleteTempProducts(sql, ids);
      await deleteTestUser(sql, userId);
    }
  });
});
