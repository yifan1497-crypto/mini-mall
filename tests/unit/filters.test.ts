import { describe, expect, it } from "vitest";
import {
  filterProducts,
  hasActiveFilters,
  KEYWORD_MAX_LENGTH,
  matchesKeyword,
  parseProductFilters,
  type ProductFilters,
} from "@/lib/filters";
import { SEED_PRODUCTS } from "@/lib/seed-products";

const emptyFilters: ProductFilters = {
  q: "",
  roasts: [],
  origins: [],
  price: null,
};

describe("搜索与筛选参数解析（M1-04）", () => {
  it("空参数返回空筛选", () => {
    expect(parseProductFilters({})).toEqual(emptyFilters);
    expect(
      parseProductFilters({ q: "", roast: "", origin: "", price: "" }),
    ).toEqual(emptyFilters);
    expect(hasActiveFilters(emptyFilters)).toBe(false);
  });

  it("关键词去除首尾空格并截断到 50 字符", () => {
    expect(parseProductFilters({ q: "  耶加雪菲  " }).q).toBe("耶加雪菲");
    const longKeyword = "a".repeat(KEYWORD_MAX_LENGTH + 10);
    expect(parseProductFilters({ q: longKeyword }).q).toHaveLength(
      KEYWORD_MAX_LENGTH,
    );
  });

  it("烘焙度与产区支持多选、去重并忽略未知值", () => {
    const filters = parseProductFilters({
      roast: ["DARK", "LIGHT", "UNKNOWN", "DARK"],
      origin: ["云南", "火星", "哥伦比亚", "云南"],
    });

    expect(filters.roasts).toEqual(["LIGHT", "DARK"]);
    expect(filters.origins).toEqual(["哥伦比亚", "云南"]);
    expect(hasActiveFilters(filters)).toBe(true);
  });

  it("价格只取第一个合法单选值，非法值视为未选", () => {
    expect(parseProductFilters({ price: "MID" }).price).toBe("MID");
    expect(parseProductFilters({ price: ["HIGH", "LOW"] }).price).toBe("HIGH");
    expect(parseProductFilters({ price: "FREE" }).price).toBeNull();
    expect(parseProductFilters({ price: "" }).price).toBeNull();
  });

  it("重复的 q 只取第一个值", () => {
    expect(parseProductFilters({ q: [" 云南 ", "云南"] }).q).toBe("云南");
  });
});

describe("关键词与组合筛选逻辑（M1-04）", () => {
  it("关键词匹配名称、产区与风味，忽略大小写与首尾空格", () => {
    const product = {
      name: "Ethiopia Yirgacheffe",
      origin: "Ethiopia",
      flavorTags: ["Jasmine", "Citrus"],
    };

    expect(matchesKeyword(product, "  yirga  ")).toBe(true);
    expect(matchesKeyword(product, "ETHIOPIA")).toBe(true);
    expect(matchesKeyword(product, "citrus")).toBe(true);
    expect(matchesKeyword(product, "chocolate")).toBe(false);
    expect(matchesKeyword(product, "   ")).toBe(true);
  });

  it("按名称、产区、风味搜索种子数据", () => {
    expect(
      filterProducts(
        SEED_PRODUCTS,
        parseProductFilters({ q: "耶加雪菲" }),
      ).map((product) => product.slug),
    ).toEqual(["ethiopia-yirgacheffe-washed"]);

    expect(
      filterProducts(
        SEED_PRODUCTS,
        parseProductFilters({ q: "云南" }),
      ),
    ).toHaveLength(3);

    expect(
      filterProducts(
        SEED_PRODUCTS,
        parseProductFilters({ q: "黑巧克力" }),
      ),
    ).toHaveLength(3);
  });

  it("烘焙度 / 产区组内为或", () => {
    const roastLightOrDark = filterProducts(
      SEED_PRODUCTS,
      parseProductFilters({ roast: ["LIGHT", "DARK"] }),
    );
    expect(roastLightOrDark).toHaveLength(8);

    const yunnanOrColombia = filterProducts(
      SEED_PRODUCTS,
      parseProductFilters({ origin: ["云南", "哥伦比亚"] }),
    );
    expect(yunnanOrColombia).toHaveLength(6);
  });

  it("价格档位单选：≤59 元 / 60~99 元 / ≥100 元", () => {
    expect(
      filterProducts(SEED_PRODUCTS, parseProductFilters({ price: "LOW" })),
    ).toHaveLength(4);
    expect(
      filterProducts(SEED_PRODUCTS, parseProductFilters({ price: "MID" })),
    ).toHaveLength(4);
    expect(
      filterProducts(SEED_PRODUCTS, parseProductFilters({ price: "HIGH" })),
    ).toHaveLength(4);
  });

  it("跨组与关键词之间为且", () => {
    const yunnanLight = filterProducts(
      SEED_PRODUCTS,
      parseProductFilters({ origin: ["云南"], roast: ["LIGHT"] }),
    );
    expect(yunnanLight.map((product) => product.slug)).toEqual([
      "yunnan-baoshan-honey",
    ]);

    const ethiopiaDark = filterProducts(
      SEED_PRODUCTS,
      parseProductFilters({ q: "埃塞俄比亚", roast: ["DARK"] }),
    );
    expect(ethiopiaDark.map((product) => product.slug)).toEqual([
      "ethiopia-harar-natural",
    ]);

    const combined = filterProducts(
      SEED_PRODUCTS,
      parseProductFilters({
        q: "黑巧克力",
        roast: ["DARK"],
        price: "HIGH",
      }),
    );
    expect(combined.map((product) => product.slug)).toEqual([
      "ethiopia-harar-natural",
      "colombia-narino-natural",
      "yunnan-lincang-washed",
    ]);
  });

  it("无匹配时返回空数组，空筛选返回全部 12 款", () => {
    expect(
      filterProducts(SEED_PRODUCTS, parseProductFilters({ q: "不存在的风味" })),
    ).toHaveLength(0);
    expect(filterProducts(SEED_PRODUCTS, emptyFilters)).toHaveLength(12);
  });
});
