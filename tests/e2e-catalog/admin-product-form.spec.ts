import { expect, test, type Page } from "@playwright/test";
import { getSql, getUserIdByEmail } from "../support/e2e-db";

const BASE_URL = "http://localhost:3000";
const PASSWORD = "password123";

function uniqueSuffix(): string {
  return `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

function uniqueEmail(label: string): string {
  return `e2e-m503-${label}-${uniqueSuffix()}@example.com`;
}

async function waitForReact(page: Page, selector: string) {
  await page.waitForFunction((sel) => {
    const element = document.querySelector(sel);
    return Boolean(
      element && Object.keys(element).some((key) => key.startsWith("__react")),
    );
  }, selector);
}

async function registerViaUi(
  page: Page,
  input: { nickname: string; email: string },
) {
  await page.goto("/register");
  await expect(page.getByRole("heading", { name: "创建账号" })).toBeVisible();
  await waitForReact(page, 'form[aria-label="注册表单"] button[type="submit"]');
  await page.getByLabel("昵称").fill(input.nickname);
  await page.getByLabel("邮箱").fill(input.email);
  await page.getByLabel("密码", { exact: true }).fill(PASSWORD);
  await page.getByLabel("确认密码").fill(PASSWORD);
  await page.getByRole("button", { name: "注册", exact: true }).click();
  await expect(page).toHaveURL(`${BASE_URL}/`, { timeout: 15000 });
}

async function createAdminUser(page: Page, label: string) {
  const sql = getSql();
  const email = uniqueEmail(label);
  await registerViaUi(page, { nickname: "商品表单测试员", email });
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

async function deleteProductById(
  sql: ReturnType<typeof getSql>,
  id: string,
) {
  if (id) {
    await sql`DELETE FROM "Product" WHERE id = ${id}`;
  }
}

async function getProductIdBySlug(
  sql: ReturnType<typeof getSql>,
  slug: string,
): Promise<string | null> {
  const rows = (await sql`
    SELECT id FROM "Product" WHERE slug = ${slug} LIMIT 1
  `) as Array<{ id: string }>;
  return rows[0]?.id ?? null;
}

async function fillProductFields(
  page: Page,
  values: {
    name?: string;
    slug?: string;
    origin?: string;
    process?: string;
    roast?: string;
    flavorTags?: string;
    weightGrams?: string;
    priceYuan?: string;
    stock?: string;
    description?: string;
    imageUrl?: string;
  },
) {
  if (values.name !== undefined) await page.getByLabel("商品名称").fill(values.name);
  if (values.slug !== undefined) await page.getByLabel("slug", { exact: true }).fill(values.slug);
  if (values.origin !== undefined) await page.getByLabel("产区").fill(values.origin);
  if (values.process !== undefined) await page.getByLabel("处理法").selectOption(values.process);
  if (values.roast !== undefined) await page.getByLabel("烘焙度").selectOption(values.roast);
  if (values.flavorTags !== undefined) await page.getByLabel("风味标签").fill(values.flavorTags);
  if (values.weightGrams !== undefined) await page.getByLabel("规格（克）").fill(values.weightGrams);
  if (values.priceYuan !== undefined) await page.getByLabel("价格（元）").fill(values.priceYuan);
  if (values.stock !== undefined) await page.getByLabel("库存").fill(values.stock);
  if (values.description !== undefined) await page.getByLabel("商品简介").fill(values.description);
  if (values.imageUrl !== undefined) await page.getByLabel("主图地址").fill(values.imageUrl);
}

async function submitProductForm(page: Page, buttonName: string) {
  await waitForReact(page, 'form[aria-label="商品表单"] button[type="submit"]');
  await Promise.all([
    page.waitForResponse(
      (response) =>
        response.request().method() === "POST" &&
        response.url().includes("/admin/products"),
    ),
    page.getByRole("button", { name: buttonName, exact: true }).click(),
  ]);
}

test.describe("后台商品新增与编辑（M5-03 / AAC-02）", () => {
  test.describe.configure({ timeout: 150_000 });

  test("校验失败不写库；合法创建与编辑后顾客端同步更新；重复 slug 被拒绝", async ({
    page,
  }) => {
    const sql = getSql();
    const stamp = uniqueSuffix();
    const slug = `e2e-m503-${stamp}`;
    const productName = `E2E 测试咖啡 ${stamp}`;
    const userId = await createAdminUser(page, "crud");
    let productId: string | null = null;

    try {
      await page.goto("/admin/products/new");
      await expect(
        page.getByRole("heading", { level: 1, name: "新增商品" }),
      ).toBeVisible();

      // 1. 空表单提交：逐字段错误，不创建商品。
      await submitProductForm(page, "创建商品");
      await expect(page.locator("#product-name-error")).toHaveText(
        "请填写商品名称。",
      );
      await expect(page.locator("#product-slug-error")).toHaveText(
        "请填写 slug。",
      );
      await expect(page.locator("#product-origin-error")).toHaveText(
        "请填写产区。",
      );
      await expect(page.locator("#product-flavorTags-error")).toHaveText(
        "请填写至少一个风味标签。",
      );
      await expect(page.locator("#product-priceYuan-error")).toHaveText(
        "请填写价格。",
      );
      await expect(page.locator("#product-description-error")).toHaveText(
        "请填写商品简介。",
      );
      await expect(page.locator("#product-imageUrl-error")).toHaveText(
        "请填写主图地址。",
      );

      // 2. 非法格式：字段级错误且不写库。
      await fillProductFields(page, {
        name: "E2E 非法商品",
        slug: "Bad_Slug",
        origin: "云",
        process: "WASHED",
        roast: "LIGHT",
        flavorTags: "a,,b",
        weightGrams: "0",
        priceYuan: "12.345",
        stock: "-1",
        description: "短",
        imageUrl: "http://example.com/coffee.webp",
      });
      await submitProductForm(page, "创建商品");
      await expect(page.locator("#product-slug-error")).toHaveText(
        "slug 只能包含小写字母、数字和连字符，且不能以连字符开头或结尾。",
      );
      await expect(page.locator("#product-origin-error")).toHaveText(
        "产区需为 2~30 个字符。",
      );
      await expect(page.locator("#product-weightGrams-error")).toHaveText(
        "规格需为 1~5000 的整数（克）。",
      );
      await expect(page.locator("#product-priceYuan-error")).toContainText(
        "价格需大于 0",
      );
      await expect(page.locator("#product-stock-error")).toHaveText(
        "库存需为 0~99999 的整数。",
      );
      await expect(page.locator("#product-description-error")).toHaveText(
        "商品简介需为 5~500 个字符。",
      );
      await expect(page.locator("#product-imageUrl-error")).toHaveText(
        "主图需为内置素材路径或 https:// 图片地址。",
      );
      const illegalCount = (await sql`
        SELECT count(*)::int AS n FROM "Product" WHERE name = ${"E2E 非法商品"}
      `) as Array<{ n: number }>;
      expect(illegalCount[0].n).toBe(0);

      // 3. 合法创建：跳转列表并显示保存成功；数据库与顾客端同步可见。
      await fillProductFields(page, {
        name: productName,
        slug,
        origin: "巴拿马",
        process: "NATURAL",
        roast: "MEDIUM",
        flavorTags: "坚果，焦糖, 测试风味",
        weightGrams: "250",
        priceYuan: "88.50",
        stock: "5",
        description: "用于验证后台新增与编辑流程的商品简介内容。",
        imageUrl: "/images/products/yunnan-baoshan-honey.webp",
      });
      await page.getByRole("checkbox", { name: "上架（顾客端可见）" }).check();
      await page.getByRole("checkbox", { name: "设为精选（首页展示）" }).check();
      await submitProductForm(page, "创建商品");

      await expect(page).toHaveURL(`${BASE_URL}/admin/products?saved=created`);
      await expect(page.getByRole("status")).toHaveText("商品已创建。");

      productId = await getProductIdBySlug(sql, slug);
      expect(productId).toBeTruthy();

      const created = (await sql`
        SELECT name, slug, origin, process::text AS process, roast::text AS roast,
               "flavorTags", "weightGrams", "priceCents", stock,
               "isActive", "isFeatured", description, "imageUrl"
        FROM "Product" WHERE id = ${productId!}
      `) as Array<Record<string, unknown>>;
      expect(created[0]).toMatchObject({
        name: productName,
        slug,
        origin: "巴拿马",
        process: "NATURAL",
        roast: "MEDIUM",
        flavorTags: ["坚果", "焦糖", "测试风味"],
        weightGrams: 250,
        priceCents: 8850,
        stock: 5,
        isActive: true,
        isFeatured: true,
        description: "用于验证后台新增与编辑流程的商品简介内容。",
        imageUrl: "/images/products/yunnan-baoshan-honey.webp",
      });

      // 顾客端列表与详情可见，属性与价格正确。
      await page.goto(`/products?q=${encodeURIComponent(stamp)}`);
      await expect(
        page.getByRole("article", { name: productName }),
      ).toBeVisible();
      await page.goto(`/products/${slug}`);
      await expect(
        page.getByRole("heading", { level: 1, name: productName }),
      ).toBeVisible();
      await expect(page.getByText("¥88.50")).toBeVisible();
      await expect(page.getByText("仅剩 5 件", { exact: true })).toBeVisible();
      await expect(page.locator("dd", { hasText: "250g" })).toBeVisible();
      await expect(page.locator("dd", { hasText: "日晒" })).toBeVisible();
      await expect(page.locator("dd", { hasText: "中烘" })).toBeVisible();

      // 后台新增的产区动态出现在筛选表单，且能按该产区筛出商品。
      await page.goto("/products");
      await expect(
        page.getByRole("checkbox", { name: "巴拿马" }),
      ).toBeVisible();
      await page.goto(
        `/products?origin=${encodeURIComponent("巴拿马")}&q=${encodeURIComponent(stamp)}`,
      );
      await expect(
        page.getByRole("article", { name: productName }),
      ).toBeVisible();

      // 新设为精选且最近更新的商品出现在首页精选区（不会被更早的精选商品挤出）。
      await page.goto("/");
      const featuredRegion = page.getByRole("region", { name: "精选咖啡豆" });
      await expect(featuredRegion.getByText(productName)).toBeVisible();

      // 4. 编辑：表单回填 → 修改名称/价格/库存/风味 → 保存成功后顾客端同步。
      await page.goto(`/admin/products/${productId!}/edit`);
      await expect(
        page.getByRole("heading", { level: 1, name: "编辑商品" }),
      ).toBeVisible();
      await expect(page.getByLabel("商品名称")).toHaveValue(productName);
      await expect(page.getByLabel("slug", { exact: true })).toHaveValue(slug);
      await expect(page.getByLabel("处理法")).toHaveValue("NATURAL");
      await expect(page.getByLabel("烘焙度")).toHaveValue("MEDIUM");
      await expect(page.getByLabel("风味标签")).toHaveValue(
        "坚果, 焦糖, 测试风味",
      );
      await expect(page.getByLabel("规格（克）")).toHaveValue("250");
      await expect(page.getByLabel("价格（元）")).toHaveValue("88.50");
      await expect(page.getByLabel("库存")).toHaveValue("5");
      await expect(
        page.getByRole("checkbox", { name: "上架（顾客端可见）" }),
      ).toBeChecked();
      await expect(
        page.getByRole("checkbox", { name: "设为精选（首页展示）" }),
      ).toBeChecked();

      const editedName = `${productName} 已编辑`;
      await fillProductFields(page, {
        name: editedName,
        priceYuan: "99.99",
        stock: "12",
        flavorTags: "黑巧克力, 坚果",
      });
      await page.getByRole("checkbox", { name: "设为精选（首页展示）" }).uncheck();
      await submitProductForm(page, "保存修改");

      await expect(page).toHaveURL(`${BASE_URL}/admin/products?saved=updated`);
      await expect(page.getByRole("status")).toHaveText("商品已保存。");

      const updated = (await sql`
        SELECT name, "priceCents", stock, "flavorTags", "isActive", "isFeatured"
        FROM "Product" WHERE id = ${productId!}
      `) as Array<Record<string, unknown>>;
      expect(updated[0]).toMatchObject({
        name: editedName,
        priceCents: 9999,
        stock: 12,
        flavorTags: ["黑巧克力", "坚果"],
        isActive: true,
        isFeatured: false,
      });

      await page.goto(`/products/${slug}`);
      await expect(
        page.getByRole("heading", { level: 1, name: editedName }),
      ).toBeVisible();
      await expect(page.getByText("¥99.99")).toBeVisible();
      await expect(page.getByText("有货", { exact: true })).toBeVisible();
      await expect(page.getByText("黑巧克力", { exact: true })).toBeVisible();

      // 5. 编辑为已存在的 slug：字段级错误，数据库不被覆盖。
      await page.goto(`/admin/products/${productId!}/edit`);
      await fillProductFields(page, { slug: "ethiopia-yirgacheffe-washed" });
      await submitProductForm(page, "保存修改");
      await expect(page.locator("#product-slug-error")).toHaveText(
        "该 slug 已被占用，请更换。",
      );
      await expect(page).toHaveURL(`${BASE_URL}/admin/products/${productId!}/edit`);
      const unchanged = (await sql`
        SELECT slug, name FROM "Product" WHERE id = ${productId!}
      `) as Array<{ slug: string; name: string }>;
      expect(unchanged[0]).toEqual({ slug, name: editedName });
    } finally {
      await deleteProductById(sql, productId ?? "");
      await deleteTestUser(sql, userId);
    }
  });

  test("匿名与普通用户重放后台商品 Server Action 请求均被拒绝且不写库", async ({
    page,
    browser,
  }) => {
    const sql = getSql();
    const stamp = uniqueSuffix();
    const createSlug = `e2e-m503-forged-create-${stamp}`;
    const updateSlug = `e2e-m503-forged-update-${stamp}`;
    const adminUserId = await createAdminUser(page, "forged");
    const normalEmail = uniqueEmail("forged-user");
    const normalContext = await browser.newContext();
    const normalPage = await normalContext.newPage();
    const anonContext = await browser.newContext();
    let normalUserId = "";
    let tempProductId = "";

    async function captureServerAction(
      targetPath: string,
      pattern: string,
      fill: () => Promise<void>,
      buttonName: string,
    ) {
      await page.goto(targetPath);
      await waitForReact(page, 'form[aria-label="商品表单"] button[type="submit"]');
      await fill();

      const requestPromise = page.waitForRequest(
        (request) =>
          request.method() === "POST" &&
          Boolean(request.headers()["next-action"]),
        { timeout: 20_000 },
      );
      await page.route(pattern, async (route) => {
        if (route.request().method() === "POST") {
          await route.abort();
        } else {
          await route.continue();
        }
      });
      const clickPromise = page
        .getByRole("button", { name: buttonName, exact: true })
        .click()
        .catch(() => undefined);
      const request = await requestPromise;
      const headers = await request.allHeaders();
      const body = request.postDataBuffer();
      expect(body, "Server Action 请求应包含请求体").not.toBeNull();
      const captured = { url: request.url(), headers, body: body! };
      await clickPromise;
      await page.unroute(pattern);
      return captured;
    }

    async function replayAction(
      context: Awaited<ReturnType<typeof browser.newContext>>,
      captured: { url: string; headers: Record<string, string>; body: Buffer },
    ) {
      // 不复制管理员 Cookie；请求自动使用目标上下文自身的 Cookie。
      const headers: Record<string, string> = {};
      for (const [name, value] of Object.entries(captured.headers)) {
        const lower = name.toLowerCase();
        if (
          lower === "cookie" ||
          lower === "host" ||
          lower === "content-length"
        ) {
          continue;
        }
        headers[name] = value;
      }
      const response = await context.request.fetch(captured.url, {
        method: "POST",
        headers,
        data: captured.body,
      });
      return { status: response.status(), text: await response.text() };
    }

    try {
      // 普通用户注册（无管理员角色）。
      await registerViaUi(normalPage, {
        nickname: "构造请求普通用户",
        email: normalEmail,
      });
      normalUserId = await getUserIdByEmail(sql, normalEmail);

      // 准备一个临时商品用于捕获编辑请求。
      await sql`
        INSERT INTO "Product" (
          id, slug, name, origin, process, roast, "flavorTags",
          "weightGrams", "priceCents", stock, description, "imageUrl",
          "isActive", "isFeatured", "createdAt", "updatedAt"
        )
        VALUES (
          ${`e2e-m503-temp-${stamp}`}, ${updateSlug}, ${"待修改商品"}, ${"云南"},
          ${"WASHED"}::"ProcessMethod", ${"LIGHT"}::"RoastLevel",
          ARRAY['测试']::text[], 200, 5800, 10, ${"构造请求测试商品简介。"},
          ${"/images/products/yunnan-baoshan-honey.webp"},
          true, false, NOW(), NOW()
        )
      `;
      tempProductId = `e2e-m503-temp-${stamp}`;

      // 管理员表单发出的真实 Server Action 请求，在发往服务端前被拦截保存。
      const capturedCreate = await captureServerAction(
        "/admin/products/new",
        "**/admin/products/new",
        async () => {
          await fillProductFields(page, {
            name: "伪造创建商品",
            slug: createSlug,
            origin: "云南",
            process: "WASHED",
            roast: "LIGHT",
            flavorTags: "测试",
            weightGrams: "200",
            priceYuan: "58.00",
            stock: "10",
            description: "伪造的创建商品请求内容。",
            imageUrl: "/images/products/yunnan-baoshan-honey.webp",
          });
        },
        "创建商品",
      );

      const capturedUpdate = await captureServerAction(
        `/admin/products/${tempProductId}/edit`,
        "**/admin/products/*/edit",
        async () => {
          await fillProductFields(page, {
            name: "伪造更新商品",
            roast: "DARK",
            priceYuan: "99.00",
            stock: "0",
            flavorTags: "伪造",
          });
        },
        "保存修改",
      );

      // 匿名上下文重放创建 + 更新请求。
      const anonCreate = await replayAction(anonContext, capturedCreate);
      const anonUpdate = await replayAction(anonContext, capturedUpdate);
      expect(anonCreate.text).not.toContain("Failed to find Server Action");
      expect(anonUpdate.text).not.toContain("Failed to find Server Action");
      expect(anonCreate.text).toContain("无权限执行该操作");
      expect(anonUpdate.text).toContain("无权限执行该操作");

      // 普通用户上下文重放创建 + 更新请求。
      const userCreate = await replayAction(normalContext, capturedCreate);
      const userUpdate = await replayAction(normalContext, capturedUpdate);
      expect(userCreate.text).not.toContain("Failed to find Server Action");
      expect(userUpdate.text).not.toContain("Failed to find Server Action");
      expect(userCreate.text).toContain("无权限执行该操作");
      expect(userUpdate.text).toContain("无权限执行该操作");

      // 没有任何写入：未创建新商品，临时商品保持原值。
      const created = (await sql`
        SELECT id FROM "Product" WHERE slug = ${createSlug} LIMIT 1
      `) as Array<{ id: string }>;
      expect(created).toHaveLength(0);

      const existing = (await sql`
        SELECT name, slug, roast::text AS roast, stock, "priceCents"
        FROM "Product" WHERE id = ${tempProductId} LIMIT 1
      `) as Array<Record<string, unknown>>;
      expect(existing[0]).toEqual({
        name: "待修改商品",
        slug: updateSlug,
        roast: "LIGHT",
        stock: 10,
        priceCents: 5800,
      });
    } finally {
      await deleteProductById(sql, tempProductId);
      if (normalUserId) await deleteTestUser(sql, normalUserId);
      await deleteTestUser(sql, adminUserId);
      await normalContext.close();
      await anonContext.close();
    }
  });
});
