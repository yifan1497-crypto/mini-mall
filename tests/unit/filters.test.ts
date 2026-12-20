import { describe, expect, it } from "vitest";
import {
  collectOriginOptions,
  filterProducts,
  hasActiveFilters,
  KEYWORD_MAX_LENGTH,
  matchesKeyword,
  matchesPriceRange,
  parseProductFilters,
  PRICE_RANGE_LABELS,
  type ProductFilters,
  type ProductSearchParams,
} from "@/lib/filters";
import { SEED_PRODUCTS } from "@/lib/seed-products";

const ORIGIN_OPTIONS = ["埃塞俄比亚", "哥伦比亚", "危地马拉", "云南"];

const emptyFilters: ProductFilters = {
  q: "",
  roasts: [],
  origins: [],
  price: null,
};

function parse(params: ProductSearchParams) {
  return parseProductFilters(params, ORIGIN_OPTIONS);
}

describe("搜索与筛选参数解析（M1-04）", () => {
  it("空参数返回空筛选", () => {
    expect(parse({})).toEqual(emptyFilters);
    expect(
      parse({ q: "", roast: "", origin: "", price: "" }),
    ).toEqual(emptyFilters);
    expect(hasActiveFilters(emptyFilters)).toBe(false);
  });

  it("关键词去除首尾空格并截断到 50 字符", () => {
    expect(parse({ q: "  耶加雪菲  " }).q).toBe("耶加雪菲");
    const longKeyword = "a".repeat(KEYWORD_MAX_LENGTH + 10);
    expect(parse({ q: longKeyword }).q).toHaveLength(KEYWORD_MAX_LENGTH);
  });

  it("关键词按 Unicode 码点截断，不切断代理对，并清理截断后的尾部空格", () => {
    const emoji = "😀";
    const withEmoji =
      "a".repeat(KEYWORD_MAX_LENGTH - 1) + emoji + "尾部";
    const truncated = parse({ q: withEmoji }).q;
    expect(Array.from(truncated)).toHaveLength(KEYWORD_MAX_LENGTH);
    expect(truncated).toBe("a".repeat(KEYWORD_MAX_LENGTH - 1) + emoji);
    expect(truncated.isWellFormed()).toBe(true);

    const trailingSpace =
      "a".repeat(KEYWORD_MAX_LENGTH - 1) + "   " + "b";
    expect(parse({ q: trailingSpace }).q).toBe(
      "a".repeat(KEYWORD_MAX_LENGTH - 1),
    );
  });

  it("烘焙度与产区支持多选、去重并忽略未知值", () => {
    const filters = parse({
      roast: ["DARK", "LIGHT", "UNKNOWN", "DARK"],
      origin: ["云南", "火星", "哥伦比亚", "云南"],
    });

    expect(filters.roasts).toEqual(["LIGHT", "DARK"]);
    expect(filters.origins).toEqual(["哥伦比亚", "云南"]);
    expect(hasActiveFilters(filters)).toBe(true);
  });

  it("产区选项来自调用方传入的动态列表，后台新增产区也可识别", () => {
    const dynamicOrigins = ["巴拿马", "云南"];
    const filters = parseProductFilters(
      { origin: ["火星", "巴拿马", "云南"] },
      dynamicOrigins,
    );
    expect(filters.origins).toEqual(["巴拿马", "云南"]);

    expect(
      parseProductFilters({ origin: ["巴拿马"] }, dynamicOrigins).origins,
    ).toEqual(["巴拿马"]);
  });

  it("collectOriginOptions 从商品派生去重、去除空白并稳定排序的产区", () => {
    expect(
      collectOriginOptions([
        { origin: "云南" },
        { origin: "巴拿马" },
        { origin: " 云南 " },
        { origin: "" },
        { origin: "埃塞俄比亚" },
      ]),
    ).toEqual(["埃塞俄比亚", "巴拿马", "云南"]);
    expect(collectOriginOptions([])).toEqual([]);
  });

  it("价格只取第一个合法单选值，非法值视为未选", () => {
    expect(parse({ price: "MID" }).price).toBe("MID");
    expect(parse({ price: ["HIGH", "LOW"] }).price).toBe("HIGH");
    expect(parse({ price: "FREE" }).price).toBeNull();
    expect(parse({ price: "" }).price).toBeNull();
  });

  it("价格档位边界连续且无空洞：<60 元 / 60~99 元 / ≥100 元", () => {
    expect(PRICE_RANGE_LABELS).toEqual({
      LOW: "60 元以下",
      MID: "60~99 元",
      HIGH: "≥100 元",
    });

    expect(matchesPriceRange(5900, "LOW")).toBe(true);
    expect(matchesPriceRange(5901, "LOW")).toBe(true);
    expect(matchesPriceRange(5950, "LOW")).toBe(true); // ¥59.50
    expect(matchesPriceRange(5999, "LOW")).toBe(true);
    expect(matchesPriceRange(6000, "LOW")).toBe(false);

    expect(matchesPriceRange(5999, "MID")).toBe(false);
    expect(matchesPriceRange(6000, "MID")).toBe(true);
    expect(matchesPriceRange(9999, "MID")).toBe(true);
    expect(matchesPriceRange(10000, "MID")).toBe(false);

    expect(matchesPriceRange(9999, "HIGH")).toBe(false);
    expect(matchesPriceRange(10000, "HIGH")).toBe(true);

    // 每个价格有且仅有一个档位归属。
    for (const priceCents of [1, 3900, 5900, 5950, 5999, 6000, 8850, 9999, 10000, 16800]) {
      const matched = (["LOW", "MID", "HIGH"] as const).filter((range) =>
        matchesPriceRange(priceCents, range),
      );
      expect(matched, `价格 ${priceCents} 分应恰好命中一个档位`).toHaveLength(1);
    }
  });

  it("重复的 q 只取第一个值", () => {
    expect(parse({ q: [" 云南 ", "云南"] }).q).toBe("云南");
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
        parse({ q: "耶加雪菲" }),
      ).map((product) => product.slug),
    ).toEqual(["ethiopia-yirgacheffe-washed"]);

    expect(
      filterProducts(SEED_PRODUCTS, parse({ q: "云南" })),
    ).toHaveLength(3);

    expect(
      filterProducts(SEED_PRODUCTS, parse({ q: "黑巧克力" })),
    ).toHaveLength(3);
  });

  it("烘焙度 / 产区组内为或", () => {
    const roastLightOrDark = filterProducts(
      SEED_PRODUCTS,
      parse({ roast: ["LIGHT", "DARK"] }),
    );
    expect(roastLightOrDark).toHaveLength(8);

    const yunnanOrColombia = filterProducts(
      SEED_PRODUCTS,
      parse({ origin: ["云南", "哥伦比亚"] }),
    );
    expect(yunnanOrColombia).toHaveLength(6);
  });

  it("价格档位单选：60 元以下 / 60~99 元 / ≥100 元", () => {
    expect(
      filterProducts(SEED_PRODUCTS, parse({ price: "LOW" })),
    ).toHaveLength(4);
    expect(
      filterProducts(SEED_PRODUCTS, parse({ price: "MID" })),
    ).toHaveLength(4);
    expect(
      filterProducts(SEED_PRODUCTS, parse({ price: "HIGH" })),
    ).toHaveLength(4);
  });

  it("¥59.50 商品可被首档筛出，不落入空洞", () => {
    const special = {
      name: "测试咖啡",
      origin: "云南",
      roast: "MEDIUM" as const,
      flavorTags: ["坚果"],
      priceCents: 5950,
    };
    expect(filterProducts([special], parse({ price: "LOW" }))).toHaveLength(1);
    expect(filterProducts([special], parse({ price: "MID" }))).toHaveLength(0);
    expect(filterProducts([special], parse({ price: "HIGH" }))).toHaveLength(0);
  });

  it("跨组与关键词之间为且", () => {
    const yunnanLight = filterProducts(
      SEED_PRODUCTS,
      parse({ origin: ["云南"], roast: ["LIGHT"] }),
    );
    expect(yunnanLight.map((product) => product.slug)).toEqual([
      "yunnan-baoshan-honey",
    ]);

    const ethiopiaDark = filterProducts(
      SEED_PRODUCTS,
      parse({ q: "埃塞俄比亚", roast: ["DARK"] }),
    );
    expect(ethiopiaDark.map((product) => product.slug)).toEqual([
      "ethiopia-harar-natural",
    ]);

    const combined = filterProducts(
      SEED_PRODUCTS,
      parse({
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
      filterProducts(SEED_PRODUCTS, parse({ q: "不存在的风味" })),
    ).toHaveLength(0);
    expect(filterProducts(SEED_PRODUCTS, emptyFilters)).toHaveLength(12);
  });
});
