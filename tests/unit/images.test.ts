import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { SEED_PRODUCTS } from "@/lib/seed-products";

const IMAGE_DIR = "public/images/products";
const MAX_IMAGE_BYTES = 150 * 1024;

describe("商品图片资源（M4-05）", () => {
  const files = readdirSync(IMAGE_DIR).filter((name) =>
    name.endsWith(".webp"),
  );

  it("12 款种子商品均引用本地 WebP 图片且文件存在", () => {
    expect(SEED_PRODUCTS).toHaveLength(12);
    expect(files).toHaveLength(12);
    for (const product of SEED_PRODUCTS) {
      expect(product.imageUrl).toMatch(/^\/images\/products\/.+\.webp$/);
      const filePath = join(IMAGE_DIR, product.imageUrl.split("/").pop()!);
      expect(() => statSync(filePath), filePath).not.toThrow();
    }
    const referenced = new Set(
      SEED_PRODUCTS.map((product) => product.imageUrl.split("/").pop()),
    );
    expect(new Set(files)).toEqual(referenced);
  });

  it("所有图片为有效 WebP 且体积不超过 150KB", () => {
    for (const file of files) {
      const buffer = readFileSync(join(IMAGE_DIR, file));
      expect(buffer.subarray(0, 4).toString("ascii"), file).toBe("RIFF");
      expect(buffer.subarray(8, 12).toString("ascii"), file).toBe("WEBP");
      expect(buffer.byteLength, file).toBeGreaterThan(0);
      expect(buffer.byteLength, file).toBeLessThanOrEqual(MAX_IMAGE_BYTES);
    }
  });
});
