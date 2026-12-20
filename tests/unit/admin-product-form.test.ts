import { describe, expect, it } from "vitest";
import {
  formatCentsToYuan,
  getDefaultProductFormValues,
  getProductSavedNotice,
  isValidProductImageUrl,
  parseAdminProductInput,
  parseFlavorTags,
  parseYuanToCents,
  productToFormValues,
  type ProductFormInput,
} from "@/lib/admin-product-form";
import { isRemoteImageUrl } from "@/lib/images";

const VALID_INPUT: ProductFormInput = {
  name: "  测试咖啡豆  ",
  slug: "test-coffee-bean",
  origin: " 云南 ",
  process: "WASHED",
  roast: "LIGHT",
  flavorTags: "茉莉花，柑橘, 红茶",
  weightGrams: "200",
  priceYuan: "58.50",
  stock: "24",
  description: "这是一段用于测试的商品简介内容。",
  imageUrl: "/images/products/yunnan-baoshan-honey.webp",
  isActive: "on",
  isFeatured: null,
};

describe("价格元与分转换", () => {
  it("接受整数与一/两位小数并精确转换为分", () => {
    expect(parseYuanToCents("1")).toBe(100);
    expect(parseYuanToCents("0.01")).toBe(1);
    expect(parseYuanToCents("58")).toBe(5800);
    expect(parseYuanToCents("58.5")).toBe(5850);
    expect(parseYuanToCents(" 58.50 ")).toBe(5850);
    expect(parseYuanToCents("99999.99")).toBe(9_999_999);
  });

  it("拒绝零、负数、超过两位小数、非数字与超过上限", () => {
    for (const invalid of [
      "",
      " ",
      "0",
      "0.00",
      "-1",
      "-0.01",
      "1.234",
      ".5",
      "1,000",
      "abc",
      "100000",
      "99999.999",
      "1e3",
    ]) {
      expect(parseYuanToCents(invalid), invalid).toBeNull();
    }
  });

  it("分转元保持两位小数并可往返转换", () => {
    expect(formatCentsToYuan(1)).toBe("0.01");
    expect(formatCentsToYuan(5800)).toBe("58.00");
    expect(formatCentsToYuan(5850)).toBe("58.50");
    expect(parseYuanToCents(formatCentsToYuan(9_999_999))).toBe(9_999_999);
    expect(() => formatCentsToYuan(-1)).toThrow();
  });
});

describe("风味标签解析", () => {
  it("支持中英文逗号、去除首尾空格并去重", () => {
    expect(parseFlavorTags(" 茉莉花，柑橘, 红茶, 柑橘 ")).toEqual({
      ok: true,
      tags: ["茉莉花", "柑橘", "红茶"],
    });
  });

  it("拒绝空值、超过 8 个与单个超过 20 字符", () => {
    expect(parseFlavorTags(" , ， ")).toEqual({
      ok: false,
      error: "请填写至少一个风味标签。",
    });
    expect(
      parseFlavorTags(Array.from({ length: 9 }, (_, i) => `t${i}`).join(",")),
    ).toEqual({
      ok: false,
      error: "风味标签最多 8 个。",
    });
    expect(parseFlavorTags("a".repeat(21))).toEqual({
      ok: false,
      error: "单个风味标签需为 1~20 个字符。",
    });
    expect(
      parseFlavorTags(Array.from({ length: 8 }, (_, i) => `t${i}`).join(","))
        .ok,
    ).toBe(true);
    expect(parseFlavorTags("a".repeat(20)).ok).toBe(true);
  });
});

describe("主图地址校验", () => {
  it("接受内置素材路径与 https 地址", () => {
    expect(isValidProductImageUrl("/images/products/yunnan-baoshan-honey.webp")).toBe(
      true,
    );
    expect(isValidProductImageUrl("https://example.com/coffee.webp")).toBe(true);
    expect(
      isValidProductImageUrl("https://cdn.example.com/img/coffee.png?v=1"),
    ).toBe(true);
  });

  it("拒绝空值、http、危险协议、空白字符、凭据与超长地址", () => {
    for (const invalid of [
      "",
      " ",
      "/images/products/a.jpg",
      "/etc/passwd",
      "http://example.com/a.webp",
      "javascript:alert(1)",
      "data:image/png;base64,AAAA",
      "https://example.com/a b.webp",
      "https://user:pass@example.com/a.webp",
      "https://example.com/" + "a".repeat(600),
      "not a url",
    ]) {
      expect(isValidProductImageUrl(invalid), invalid).toBe(false);
    }
    expect(isRemoteImageUrl("https://example.com/a.webp")).toBe(true);
    expect(isRemoteImageUrl("/images/products/yunnan-baoshan-honey.webp")).toBe(
      false,
    );
  });
});

describe("parseAdminProductInput", () => {
  it("合法输入通过并清洗为入库数据", () => {
    const result = parseAdminProductInput(VALID_INPUT);

    expect(result).toEqual({
      ok: true,
      data: {
        name: "测试咖啡豆",
        slug: "test-coffee-bean",
        origin: "云南",
        process: "WASHED",
        roast: "LIGHT",
        flavorTags: ["茉莉花", "柑橘", "红茶"],
        weightGrams: 200,
        priceCents: 5850,
        stock: 24,
        description: "这是一段用于测试的商品简介内容。",
        imageUrl: "/images/products/yunnan-baoshan-honey.webp",
        isActive: true,
        isFeatured: false,
      },
    });
  });

  it("缺失字段返回逐字段中文错误", () => {
    const result = parseAdminProductInput({
      name: "",
      slug: "",
      origin: "",
      process: "BAD",
      roast: "BAD",
      flavorTags: "",
      weightGrams: "",
      priceYuan: "",
      stock: "",
      description: "",
      imageUrl: "",
      isActive: null,
      isFeatured: null,
    });

    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.fieldErrors).toMatchObject({
        name: "请填写商品名称。",
        slug: "请填写 slug。",
        origin: "请填写产区。",
        process: "请选择有效的处理法。",
        roast: "请选择有效的烘焙度。",
        flavorTags: "请填写至少一个风味标签。",
        weightGrams: "请填写规格（克）。",
        priceYuan: "请填写价格。",
        stock: "请填写库存。",
        description: "请填写商品简介。",
        imageUrl: "请填写主图地址。",
      });
      expect(result.values.isActive).toBe(false);
      expect(result.values.isFeatured).toBe(false);
    }
  });

  it("长度、格式与业务边界均被拒绝", () => {
    const invalidCases: Array<[Partial<ProductFormInput>, string]> = [
      [{ name: "咖" }, "name"],
      [{ name: "咖".repeat(61) }, "name"],
      [{ slug: "a" }, "slug"],
      [{ slug: "Bad_Slug" }, "slug"],
      [{ slug: "a--b" }, "slug"],
      [{ slug: "-abc" }, "slug"],
      [{ slug: "a".repeat(81) }, "slug"],
      [{ origin: "云" }, "origin"],
      [{ origin: "云".repeat(31) }, "origin"],
      [{ weightGrams: "0" }, "weightGrams"],
      [{ weightGrams: "5001" }, "weightGrams"],
      [{ weightGrams: "1.5" }, "weightGrams"],
      [{ priceYuan: "0" }, "priceYuan"],
      [{ priceYuan: "-1" }, "priceYuan"],
      [{ priceYuan: "1.234" }, "priceYuan"],
      [{ priceYuan: "100000" }, "priceYuan"],
      [{ stock: "-1" }, "stock"],
      [{ stock: "1.5" }, "stock"],
      [{ stock: "100000" }, "stock"],
      [{ description: "太短了" }, "description"],
      [{ description: "字".repeat(501) }, "description"],
      [{ imageUrl: "http://example.com/a.webp" }, "imageUrl"],
    ];

    for (const [override, field] of invalidCases) {
      const result = parseAdminProductInput({ ...VALID_INPUT, ...override });
      expect(result.ok, `${field}: ${JSON.stringify(override)}`).toBe(false);
      if (!result.ok) {
        expect(result.fieldErrors[field as keyof typeof result.fieldErrors], field)
          .toBeTruthy();
      }
    }
  });

  it("边界值可通过：名称/库存/描述最小与最大值、库存 0", () => {
    const result = parseAdminProductInput({
      ...VALID_INPUT,
      name: "咖啡",
      description: "一二三四五",
      stock: "0",
      priceYuan: "0.01",
      weightGrams: "1",
      flavorTags: "单一",
      imageUrl: "https://example.com/coffee.webp",
    });
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.data.priceCents).toBe(1);
      expect(result.data.stock).toBe(0);
      expect(result.data.weightGrams).toBe(1);
    }

    const max = parseAdminProductInput({
      ...VALID_INPUT,
      name: "咖".repeat(60),
      description: "字".repeat(500),
      stock: "99999",
      weightGrams: "5000",
    });
    expect(max.ok).toBe(true);
  });
});

describe("表单默认值与回填", () => {
  it("默认值：上架、非精选、含默认规格", () => {
    expect(getDefaultProductFormValues()).toMatchObject({
      process: "WASHED",
      roast: "LIGHT",
      weightGrams: "200",
      stock: "0",
      isActive: true,
      isFeatured: false,
    });
  });

  it("商品记录转换为表单值", () => {
    expect(
      productToFormValues({
        name: "测试咖啡豆",
        slug: "test-coffee-bean",
        origin: "云南",
        process: "HONEY",
        roast: "MEDIUM",
        flavorTags: ["红糖", "柑橘"],
        weightGrams: 200,
        priceCents: 6805,
        stock: 3,
        description: "简介内容测试",
        imageUrl: "/images/products/yunnan-baoshan-honey.webp",
        isActive: false,
        isFeatured: true,
      }),
    ).toEqual({
      name: "测试咖啡豆",
      slug: "test-coffee-bean",
      origin: "云南",
      process: "HONEY",
      roast: "MEDIUM",
      flavorTags: "红糖, 柑橘",
      weightGrams: "200",
      priceYuan: "68.05",
      stock: "3",
      description: "简介内容测试",
      imageUrl: "/images/products/yunnan-baoshan-honey.webp",
      isActive: false,
      isFeatured: true,
    });
  });
});

describe("getProductSavedNotice", () => {
  it("只识别白名单内的保存提示键", () => {
    expect(getProductSavedNotice("created")).toBe("商品已创建。");
    expect(getProductSavedNotice("updated")).toBe("商品已保存。");
    expect(getProductSavedNotice("activated")).toBe("商品已上架。");
    expect(getProductSavedNotice("deactivated")).toBe("商品已下架。");
    expect(getProductSavedNotice("deleted")).toBe("商品已删除。");
  });

  it("非法值与原型属性返回 null", () => {
    expect(getProductSavedNotice("")).toBeNull();
    expect(getProductSavedNotice("unknown")).toBeNull();
    expect(getProductSavedNotice("toString")).toBeNull();
    expect(getProductSavedNotice(undefined)).toBeNull();
    expect(getProductSavedNotice(["created"])).toBeNull();
  });
});
