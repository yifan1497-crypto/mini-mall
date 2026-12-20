import { describe, expect, it } from "vitest";
import {
  ADMIN_USER_KEYWORD_MAX_LENGTH,
  buildAdminUsersHref,
  hasActiveAdminUserFilters,
  parseAdminUserFilters,
} from "@/lib/admin-users";

describe("parseAdminUserFilters", () => {
  it("缺省参数返回空关键词与第 1 页", () => {
    expect(parseAdminUserFilters({})).toEqual({ q: "", page: 1 });
  });

  it("关键词去除首尾空格并截断到上限", () => {
    const longKeyword = "a".repeat(ADMIN_USER_KEYWORD_MAX_LENGTH + 10);
    expect(parseAdminUserFilters({ q: "  咖啡爱好者  " }).q).toBe(
      "咖啡爱好者",
    );
    expect(parseAdminUserFilters({ q: longKeyword }).q).toHaveLength(
      ADMIN_USER_KEYWORD_MAX_LENGTH,
    );
  });

  it("页码只接受正整数，数组参数取第一个值", () => {
    expect(parseAdminUserFilters({ page: "3" }).page).toBe(3);
    expect(parseAdminUserFilters({ page: "0" }).page).toBe(1);
    expect(parseAdminUserFilters({ page: "-2" }).page).toBe(1);
    expect(parseAdminUserFilters({ page: "2.5" }).page).toBe(1);
    expect(parseAdminUserFilters({ page: "abc" }).page).toBe(1);
    expect(
      parseAdminUserFilters({ q: ["user-a@example.com", "user-b"], page: ["2"] }),
    ).toEqual({ q: "user-a@example.com", page: 2 });
  });
});

describe("hasActiveAdminUserFilters", () => {
  it("仅页码不视为搜索条件，关键词非空才算", () => {
    expect(hasActiveAdminUserFilters({ q: "", page: 5 })).toBe(false);
    expect(hasActiveAdminUserFilters({ q: "user", page: 1 })).toBe(true);
  });
});

describe("buildAdminUsersHref", () => {
  it("无关键词时返回列表根路径", () => {
    expect(buildAdminUsersHref({ q: "" })).toBe("/admin/users");
    expect(buildAdminUsersHref({ q: "" }, 1)).toBe("/admin/users");
  });

  it("保留编码后的关键词，页码大于 1 才写入", () => {
    const href = buildAdminUsersHref({ q: "user+tag@example.com" }, 2);
    const url = new URL(href, "http://localhost");
    expect(url.pathname).toBe("/admin/users");
    expect(url.searchParams.get("q")).toBe("user+tag@example.com");
    expect(url.searchParams.get("page")).toBe("2");

    const firstPage = new URL(
      buildAdminUsersHref({ q: "咖啡 爱好者" }, 1),
      "http://localhost",
    );
    expect(firstPage.searchParams.get("q")).toBe("咖啡 爱好者");
    expect(firstPage.searchParams.has("page")).toBe(false);
  });
});
