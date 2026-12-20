import { existsSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import {
  buildSeedProductUpsert,
  SEED_PRODUCTS,
} from "@/lib/seed-products";

const PRICE_BUCKETS = {
  low: (cents: number) => cents < 6000,
  mid: (cents: number) => cents >= 6000 && cents < 10000,
  high: (cents: number) => cents >= 10000,
} as const;

describe("演示商品种子数据（M1-01）", () => {
  it("包含 12 款商品且 slug 唯一", () => {
    expect(SEED_PRODUCTS).toHaveLength(12);
    const slugs = SEED_PRODUCTS.map((product) => product.slug);
    expect(new Set(slugs).size).toBe(12);
    for (const slug of slugs) {
      expect(slug).toMatch(/^[a-z0-9]+(-[a-z0-9]+)*$/);
    }
  });

  it("覆盖 3~4 个产区、三种烘焙度、三种处理法", () => {
    const origins = new Set(SEED_PRODUCTS.map((product) => product.origin));
    expect(origins.size).toBeGreaterThanOrEqual(3);
    expect(origins.size).toBeLessThanOrEqual(4);

    expect(new Set(SEED_PRODUCTS.map((product) => product.roast))).toEqual(
      new Set(["LIGHT", "MEDIUM", "DARK"]),
    );
    expect(new Set(SEED_PRODUCTS.map((product) => product.process))).toEqual(
      new Set(["WASHED", "NATURAL", "HONEY"]),
    );
  });

  it("每款字段满足 PRD 约束", () => {
    for (const product of SEED_PRODUCTS) {
      expect(product.name.trim().length).toBeGreaterThan(0);
      expect(product.description.trim().length).toBeGreaterThan(0);
      expect(product.flavorTags.length).toBeGreaterThanOrEqual(2);
      expect(product.flavorTags.length).toBeLessThanOrEqual(3);
      expect(new Set(product.flavorTags).size).toBe(product.flavorTags.length);
      expect(product.weightGrams).toBe(200);
      expect(Number.isInteger(product.priceCents)).toBe(true);
      expect(product.priceCents).toBeGreaterThanOrEqual(3900);
      expect(product.priceCents).toBeLessThanOrEqual(16800);
      expect(Number.isInteger(product.stock)).toBe(true);
      expect(product.stock).toBeGreaterThanOrEqual(0);
      expect(product.isActive).toBe(true);
      expect(product.imageUrl).toBe(
        `/images/products/${product.slug}.webp`,
      );
    }
  });

  it("价格档位全部有商品覆盖", () => {
    for (const [bucket, matches] of Object.entries(PRICE_BUCKETS)) {
      expect(
        SEED_PRODUCTS.some((product) => matches(product.priceCents)),
        `缺少价格档位 ${bucket}`,
      ).toBe(true);
    }
    expect(
      SEED_PRODUCTS.every(
        (product) =>
          PRICE_BUCKETS.low(product.priceCents) ||
          PRICE_BUCKETS.mid(product.priceCents) ||
          PRICE_BUCKETS.high(product.priceCents),
      ),
    ).toBe(true);
  });

  it("包含售罄、低库存与 3~4 款精选商品", () => {
    expect(SEED_PRODUCTS.some((product) => product.stock === 0)).toBe(true);
    expect(
      SEED_PRODUCTS.some((product) => product.stock > 0 && product.stock <= 5),
    ).toBe(true);
    const featured = SEED_PRODUCTS.filter((product) => product.isFeatured);
    expect(featured.length).toBeGreaterThanOrEqual(3);
    expect(featured.length).toBeLessThanOrEqual(4);
  });

  it("种子 upsert 只创建缺失商品，不覆盖已有商品字段", () => {
    for (const product of SEED_PRODUCTS) {
      const upsert = buildSeedProductUpsert(product);
      expect(upsert.where).toEqual({ slug: product.slug });
      expect(upsert.create).toBe(product);
      expect(upsert.update).toEqual({});
      for (const mutableField of [
        "stock",
        "priceCents",
        "description",
        "isActive",
        "isFeatured",
      ]) {
        expect(upsert.update).not.toHaveProperty(mutableField);
      }
    }
  });

  it("商品描述无“带到一点”错字", () => {
    expect(
      SEED_PRODUCTS.some((product) => product.description.includes("带到一点")),
    ).toBe(false);
  });

  it("每款商品图片文件存在", () => {
    for (const product of SEED_PRODUCTS) {
      const imagePath = path.resolve(
        process.cwd(),
        "public",
        product.imageUrl.replace(/^\//, ""),
      );
      expect(existsSync(imagePath), `缺少图片：${product.imageUrl}`).toBe(true);
    }
  });
});
