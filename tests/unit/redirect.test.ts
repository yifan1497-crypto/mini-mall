import { describe, expect, it } from "vitest";
import {
  buildLoginRedirect,
  DEFAULT_NEXT_PATH,
  getSafeNextPath,
  MAX_NEXT_PATH_LENGTH,
  withNextParam,
} from "@/lib/redirect";

describe("登录回跳地址安全校验（M2-02）", () => {
  it("允许站内路径并保留查询串", () => {
    expect(getSafeNextPath("/cart")).toBe("/cart");
    expect(getSafeNextPath("/checkout?step=1&from=cart")).toBe(
      "/checkout?step=1&from=cart",
    );
    expect(getSafeNextPath("  /orders  ")).toBe("/orders");
    expect(getSafeNextPath(["/orders", "/cart"])).toBe("/orders");
    expect(getSafeNextPath("/products/ethiopia-yirgacheffe-washed")).toBe(
      "/products/ethiopia-yirgacheffe-washed",
    );
  });

  it("空值、缺失与非字符串值回退首页", () => {
    expect(getSafeNextPath(undefined)).toBe(DEFAULT_NEXT_PATH);
    expect(getSafeNextPath("")).toBe(DEFAULT_NEXT_PATH);
    expect(getSafeNextPath("   ")).toBe(DEFAULT_NEXT_PATH);
    expect(getSafeNextPath([])).toBe(DEFAULT_NEXT_PATH);
  });

  it("拒绝外链、协议相对地址、反斜杠与危险协议", () => {
    const dangerous = [
      "https://evil.com",
      "http://evil.com/cart",
      "//evil.com",
      "///evil.com",
      "/\\evil.com",
      "\\\\evil.com",
      "/%5Cevil.com",
      "/%2F%2Fevil.com",
      "javascript:alert(1)",
      "data:text/html,hi",
      "cart",
      "/..//evil.com",
      "/%2e%2e//evil.com",
      "/foo\r\nSet-Cookie: x=1",
      "/foo%00bar",
      "/foo\u0007bar",
    ];

    for (const value of dangerous) {
      expect(getSafeNextPath(value), value).toBe(DEFAULT_NEXT_PATH);
    }

    expect(getSafeNextPath(["//evil.com", "/cart"])).toBe(DEFAULT_NEXT_PATH);
  });

  it("回退登录/注册页，避免登录后循环跳转", () => {
    expect(getSafeNextPath("/login")).toBe(DEFAULT_NEXT_PATH);
    expect(getSafeNextPath("/login?next=/cart")).toBe(DEFAULT_NEXT_PATH);
    expect(getSafeNextPath("/register")).toBe(DEFAULT_NEXT_PATH);
    expect(getSafeNextPath("/register?next=/cart")).toBe(DEFAULT_NEXT_PATH);
  });

  it("超过长度上限时回退首页", () => {
    const ok = `/${"a".repeat(MAX_NEXT_PATH_LENGTH - 1)}`;
    expect(getSafeNextPath(ok)).toBe(ok);
    const tooLong = `/${"a".repeat(MAX_NEXT_PATH_LENGTH)}`;
    expect(getSafeNextPath(tooLong)).toBe(DEFAULT_NEXT_PATH);
  });

  it("buildLoginRedirect 只把安全站内路径写入 next", () => {
    expect(buildLoginRedirect()).toBe("/login");
    expect(buildLoginRedirect("/cart")).toBe("/login?next=%2Fcart");
    expect(buildLoginRedirect("/checkout?step=1")).toBe(
      "/login?next=%2Fcheckout%3Fstep%3D1",
    );
    expect(buildLoginRedirect("https://evil.com")).toBe("/login");
    expect(buildLoginRedirect("//evil.com")).toBe("/login");
    expect(buildLoginRedirect("/login")).toBe("/login");
  });

  it("withNextParam 在登录/注册页之间保留安全的 next", () => {
    expect(withNextParam("/register", "/cart")).toBe(
      "/register?next=%2Fcart",
    );
    expect(withNextParam("/login", "/checkout?from=cart")).toBe(
      "/login?next=%2Fcheckout%3Ffrom%3Dcart",
    );
    expect(withNextParam("/register", "/")).toBe("/register");
    expect(withNextParam("/login", "//evil.com")).toBe("/login");
  });
});
