import { afterAll, describe, expect, it } from "vitest";
import { prisma } from "@/lib/db";
import {
  buildSeedProductUpsert,
  SEED_PRODUCTS,
} from "@/lib/seed-products";

/**
 * 种子商品 upsert 行为（M1 代码审查遗留），只允许守卫测试分支。
 */
const RUN_ID = `seed-upsert-${Date.now()}`;
const TEMP_SLUG = `${RUN_ID}-colombia-narino`;

const template = SEED_PRODUCTS.find(
  (product) => product.slug === "colombia-narino-natural",
);
if (!template) {
  throw new Error("缺少用于测试的种子商品模板。");
}

const tempProduct = {
  ...template,
  slug: TEMP_SLUG,
  name: "种子 upsert 测试商品",
};

afterAll(async () => {
  await prisma.product.deleteMany({ where: { slug: TEMP_SLUG } });
  await prisma.$disconnect();
});

describe("种子商品 upsert（幂等且不覆盖已有数据）", () => {
  it("首次 upsert 创建缺失商品", async () => {
    const created = await prisma.product.upsert(buildSeedProductUpsert(tempProduct));
    expect(created.slug).toBe(TEMP_SLUG);
    expect(created.stock).toBe(tempProduct.stock);
    expect(created.priceCents).toBe(tempProduct.priceCents);
    expect(created.description).toBe(tempProduct.description);
    expect(created.isActive).toBe(tempProduct.isActive);
    expect(created.isFeatured).toBe(tempProduct.isFeatured);
  });

  it("重复 upsert 不重置库存、价格、简介、上下架与精选状态", async () => {
    await prisma.product.update({
      where: { slug: TEMP_SLUG },
      data: {
        stock: 1,
        priceCents: 1234,
        description: "管理员修改后的商品简介",
        isActive: false,
        isFeatured: true,
      },
    });

    const second = await prisma.product.upsert(
      buildSeedProductUpsert(tempProduct),
    );

    expect(second).toMatchObject({
      slug: TEMP_SLUG,
      stock: 1,
      priceCents: 1234,
      description: "管理员修改后的商品简介",
      isActive: false,
      isFeatured: true,
    });
    expect(
      await prisma.product.count({ where: { slug: TEMP_SLUG } }),
    ).toBe(1);
  });
});
