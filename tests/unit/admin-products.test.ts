import { describe, expect, it } from "vitest";
import {
  ADMIN_PRODUCTS_PAGE_SIZE,
  ADMIN_PRODUCT_KEYWORD_MAX_LENGTH,
  buildAdminProductsHref,
  getAdminPagination,
  hasActiveAdminProductFilters,
  parseAdminProductFilters,
} from "@/lib/admin-products";

describe("parseAdminProductFilters", () => {
  it("缺省参数返回默认筛选与第 1 页", () => {
    expect(parseAdminProductFilters({})).toEqual({
      q: "",
      status: "ALL",
      roast: null,
      page: 1,
    });
  });

  it("关键词去除首尾空格并截断到 50 字符", () => {
    const longKeyword = "a".repeat(ADMIN_PRODUCT_KEYWORD_MAX_LENGTH + 10);
    expect(parseAdminProductFilters({ q: "  耶加雪菲  " }).q).toBe(
      "耶加雪菲",
    );
    expect(parseAdminProductFilters({ q: longKeyword }).q).toHaveLength(
      ADMIN_PRODUCT_KEYWORD_MAX_LENGTH,
    );
  });

  it("只接受合法状态与烘焙度，非法值回退默认", () => {
    expect(
      parseAdminProductFilters({ status: "ACTIVE", roast: "LIGHT" }),
    ).toMatchObject({ status: "ACTIVE", roast: "LIGHT" });
    expect(
      parseAdminProductFilters({ status: "INACTIVE", roast: "DARK" }),
    ).toMatchObject({ status: "INACTIVE", roast: "DARK" });
    expect(
      parseAdminProductFilters({ status: "active", roast: "light" }),
    ).toMatchObject({ status: "ALL", roast: null });
    expect(
      parseAdminProductFilters({ status: "DELETED", roast: "EXTRA_DARK" }),
    ).toMatchObject({ status: "ALL", roast: null });
  });

  it("页码只接受正整数，数组参数取第一个值", () => {
    expect(parseAdminProductFilters({ page: "3" }).page).toBe(3);
    expect(parseAdminProductFilters({ page: "0" }).page).toBe(1);
    expect(parseAdminProductFilters({ page: "-2" }).page).toBe(1);
    expect(parseAdminProductFilters({ page: "2.5" }).page).toBe(1);
    expect(parseAdminProductFilters({ page: "abc" }).page).toBe(1);
    expect(
      parseAdminProductFilters({ q: ["云南", "耶加雪菲"], status: ["ACTIVE"] }),
    ).toMatchObject({ q: "云南", status: "ACTIVE" });
  });
});

describe("hasActiveAdminProductFilters", () => {
  it("仅页码不视为筛选条件", () => {
    expect(
      hasActiveAdminProductFilters({
        q: "",
        status: "ALL",
        roast: null,
        page: 4,
      }),
    ).toBe(false);
    expect(
      hasActiveAdminProductFilters({
        q: "云南",
        status: "ALL",
        roast: null,
        page: 1,
      }),
    ).toBe(true);
    expect(
      hasActiveAdminProductFilters({
        q: "",
        status: "ACTIVE",
        roast: null,
        page: 1,
      }),
    ).toBe(true);
    expect(
      hasActiveAdminProductFilters({
        q: "",
        status: "ALL",
        roast: "MEDIUM",
        page: 1,
      }),
    ).toBe(true);
  });
});

describe("getAdminPagination", () => {
  it("空结果仍有第 1 页且区间为 0-0", () => {
    expect(getAdminPagination(0, 5)).toEqual({
      total: 0,
      page: 1,
      totalPages: 1,
      skip: 0,
      take: ADMIN_PRODUCTS_PAGE_SIZE,
      from: 0,
      to: 0,
    });
  });

  it("按每页 20 条计算区间", () => {
    expect(getAdminPagination(45, 1)).toMatchObject({
      page: 1,
      totalPages: 3,
      skip: 0,
      from: 1,
      to: 20,
    });
    expect(getAdminPagination(45, 3)).toMatchObject({
      page: 3,
      totalPages: 3,
      skip: 40,
      from: 41,
      to: 45,
    });
  });

  it("页码越界时收敛到有效范围", () => {
    expect(getAdminPagination(45, 99).page).toBe(3);
    expect(getAdminPagination(45, 99)).toMatchObject({
      skip: 40,
      from: 41,
      to: 45,
    });
    expect(getAdminPagination(12, -1).page).toBe(1);
    expect(getAdminPagination(12, Number.NaN).page).toBe(1);
  });
});

describe("buildAdminProductsHref", () => {
  it("无筛选时返回列表根路径", () => {
    expect(
      buildAdminProductsHref({ q: "", status: "ALL", roast: null }),
    ).toBe("/admin/products");
    expect(
      buildAdminProductsHref({ q: "", status: "ALL", roast: null }, 1),
    ).toBe("/admin/products");
  });

  it("保留筛选条件并编码关键词，页码大于 1 才写入", () => {
    const href = buildAdminProductsHref(
      { q: "云南 咖啡", status: "INACTIVE", roast: "DARK" },
      2,
    );
    const url = new URL(href, "http://localhost");
    expect(url.pathname).toBe("/admin/products");
    expect(url.searchParams.get("q")).toBe("云南 咖啡");
    expect(url.searchParams.get("status")).toBe("INACTIVE");
    expect(url.searchParams.get("roast")).toBe("DARK");
    expect(url.searchParams.get("page")).toBe("2");
  });
});
