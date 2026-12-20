import { describe, expect, it } from "vitest";
import {
  ADMIN_ORDER_KEYWORD_MAX_LENGTH,
  buildAdminOrdersHref,
  getAdminOrderCreatedAtRange,
  hasActiveAdminOrderFilters,
  parseAdminOrderDateKey,
  parseAdminOrderFilters,
} from "@/lib/admin-orders";

describe("parseAdminOrderDateKey", () => {
  it("接受真实存在的 YYYY-MM-DD 日期并去除首尾空格", () => {
    expect(parseAdminOrderDateKey("2026-12-20")).toBe("2026-12-20");
    expect(parseAdminOrderDateKey(" 2024-02-29 ")).toBe("2024-02-29");
  });

  it("拒绝不存在、非闰年 2 月 29 日、格式错误与过小年份", () => {
    for (const invalid of [
      "",
      "2026-2-9",
      "2026/12/20",
      "2026-02-30",
      "2026-13-01",
      "2025-02-29",
      "0999-01-01",
      "abc",
      "2026-12-20T00:00:00Z",
    ]) {
      expect(parseAdminOrderDateKey(invalid), invalid).toBeNull();
    }
  });
});

describe("parseAdminOrderFilters", () => {
  it("缺省参数返回默认筛选与第 1 页", () => {
    expect(parseAdminOrderFilters({})).toEqual({
      q: "",
      status: "ALL",
      from: null,
      to: null,
      page: 1,
    });
  });

  it("关键词去除首尾空格并截断到上限", () => {
    const longKeyword = "a".repeat(ADMIN_ORDER_KEYWORD_MAX_LENGTH + 10);
    expect(parseAdminOrderFilters({ q: "  MM202612180001  " }).q).toBe(
      "MM202612180001",
    );
    expect(parseAdminOrderFilters({ q: longKeyword }).q).toHaveLength(
      ADMIN_ORDER_KEYWORD_MAX_LENGTH,
    );
  });

  it("只接受合法状态，非法值回退 ALL", () => {
    for (const status of [
      "PENDING_SHIPMENT",
      "SHIPPED",
      "COMPLETED",
      "CANCELLED",
      "ALL",
    ]) {
      expect(parseAdminOrderFilters({ status }).status).toBe(status);
    }
    expect(parseAdminOrderFilters({ status: "shipped" }).status).toBe("ALL");
    expect(parseAdminOrderFilters({ status: "UNKNOWN" }).status).toBe("ALL");
  });

  it("接受合法日期范围，非法日期与反向范围回退为空", () => {
    expect(
      parseAdminOrderFilters({ from: "2026-12-01", to: "2026-12-20" }),
    ).toMatchObject({ from: "2026-12-01", to: "2026-12-20" });
    expect(
      parseAdminOrderFilters({ from: "2026-02-30", to: "bad" }),
    ).toMatchObject({ from: null, to: null });
    expect(
      parseAdminOrderFilters({ from: "2026-12-21", to: "2026-12-20" }),
    ).toMatchObject({ from: null, to: null });
    expect(parseAdminOrderFilters({ from: "2026-12-20" })).toMatchObject({
      from: "2026-12-20",
      to: null,
    });
  });

  it("页码只接受正整数，数组参数取第一个值", () => {
    expect(parseAdminOrderFilters({ page: "3" }).page).toBe(3);
    expect(parseAdminOrderFilters({ page: "0" }).page).toBe(1);
    expect(parseAdminOrderFilters({ page: "-1" }).page).toBe(1);
    expect(parseAdminOrderFilters({ page: "2.5" }).page).toBe(1);
    expect(parseAdminOrderFilters({ page: "abc" }).page).toBe(1);
    expect(
      parseAdminOrderFilters({
        q: ["order-a", "order-b"],
        status: ["SHIPPED", "COMPLETED"],
        from: ["2026-12-01"],
      }),
    ).toMatchObject({
      q: "order-a",
      status: "SHIPPED",
      from: "2026-12-01",
    });
  });
});

describe("getAdminOrderCreatedAtRange", () => {
  it("按 Asia/Shanghai 自然日闭区间转换为 UTC 时间范围", () => {
    expect(
      getAdminOrderCreatedAtRange({
        from: "2026-12-20",
        to: "2026-12-20",
      }),
    ).toEqual({
      gte: new Date("2026-12-19T16:00:00.000Z"),
      lt: new Date("2026-12-20T16:00:00.000Z"),
    });
  });

  it("仅起始或仅结束日期时只设置单边边界", () => {
    expect(
      getAdminOrderCreatedAtRange({ from: "2026-12-01", to: null }),
    ).toEqual({
      gte: new Date("2026-11-30T16:00:00.000Z"),
    });
    expect(
      getAdminOrderCreatedAtRange({ from: null, to: "2026-12-20" }),
    ).toEqual({
      lt: new Date("2026-12-20T16:00:00.000Z"),
    });
  });

  it("无日期、非法日期与反向范围返回 null", () => {
    expect(getAdminOrderCreatedAtRange({ from: null, to: null })).toBeNull();
    expect(
      getAdminOrderCreatedAtRange({ from: "bad", to: null }),
    ).toBeNull();
    expect(
      getAdminOrderCreatedAtRange({ from: null, to: "2026-02-30" }),
    ).toBeNull();
    expect(
      getAdminOrderCreatedAtRange({ from: "2026-12-21", to: "2026-12-20" }),
    ).toBeNull();
  });
});

describe("hasActiveAdminOrderFilters", () => {
  it("仅页码不视为筛选条件，关键词/状态/日期任一存在即为有筛选", () => {
    const base = {
      q: "",
      status: "ALL" as const,
      from: null,
      to: null,
      page: 2,
    };
    expect(hasActiveAdminOrderFilters(base)).toBe(false);
    expect(hasActiveAdminOrderFilters({ ...base, q: "MM" })).toBe(true);
    expect(hasActiveAdminOrderFilters({ ...base, status: "SHIPPED" })).toBe(
      true,
    );
    expect(hasActiveAdminOrderFilters({ ...base, from: "2026-12-01" })).toBe(
      true,
    );
    expect(hasActiveAdminOrderFilters({ ...base, to: "2026-12-20" })).toBe(
      true,
    );
  });
});

describe("buildAdminOrdersHref", () => {
  it("无筛选时返回列表根路径", () => {
    expect(
      buildAdminOrdersHref({
        q: "",
        status: "ALL",
        from: null,
        to: null,
      }),
    ).toBe("/admin/orders");
    expect(
      buildAdminOrdersHref(
        { q: "", status: "ALL", from: null, to: null },
        1,
      ),
    ).toBe("/admin/orders");
  });

  it("保留筛选条件并编码关键词，页码大于 1 才写入", () => {
    const href = buildAdminOrdersHref(
      {
        q: "user+tag@example.com",
        status: "CANCELLED",
        from: "2026-12-01",
        to: "2026-12-20",
      },
      3,
    );
    const url = new URL(href, "http://localhost");
    expect(url.pathname).toBe("/admin/orders");
    expect(url.searchParams.get("q")).toBe("user+tag@example.com");
    expect(url.searchParams.get("status")).toBe("CANCELLED");
    expect(url.searchParams.get("from")).toBe("2026-12-01");
    expect(url.searchParams.get("to")).toBe("2026-12-20");
    expect(url.searchParams.get("page")).toBe("3");

    const noPage = new URL(
      buildAdminOrdersHref(
        {
          q: "user+tag@example.com",
          status: "CANCELLED",
          from: "2026-12-01",
          to: "2026-12-20",
        },
        1,
      ),
      "http://localhost",
    );
    expect(noPage.searchParams.has("page")).toBe(false);
  });
});
