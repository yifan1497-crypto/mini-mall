import { describe, expect, it } from "vitest";
import {
  decideAuthRequest,
  EXAMPLE_AUTH_SECRET,
  isForbiddenAuthPath,
  resolveAuthSecret,
  validateSignUpPayload,
} from "@/lib/auth-validation";

describe("resolveAuthSecret", () => {
  it("拒绝缺失、过短与示例占位符", () => {
    expect(() => resolveAuthSecret(undefined)).toThrow();
    expect(() => resolveAuthSecret("")).toThrow();
    expect(() => resolveAuthSecret("a".repeat(31))).toThrow();
    expect(() => resolveAuthSecret(EXAMPLE_AUTH_SECRET)).toThrow();
    expect(() => resolveAuthSecret("replace-with-something-else")).toThrow();
  });

  it("接受恰好 32 字符并去除首尾空格", () => {
    const secret = "b".repeat(32);
    expect(resolveAuthSecret(`  ${secret}  `)).toBe(secret);
  });
});

describe("isForbiddenAuthPath", () => {
  it("拒绝 update-user 及其子路径", () => {
    expect(isForbiddenAuthPath("/update-user")).toBe(true);
    expect(isForbiddenAuthPath("/update-user/avatar")).toBe(true);
  });

  it("不影响其他端点与相似前缀", () => {
    expect(isForbiddenAuthPath("/sign-up/email")).toBe(false);
    expect(isForbiddenAuthPath("/update-userx")).toBe(false);
    expect(isForbiddenAuthPath("/update-session")).toBe(false);
  });
});

describe("validateSignUpPayload", () => {
  it("非对象或字段类型异常时交给 Better Auth 处理", () => {
    expect(validateSignUpPayload(null)).toEqual({ status: "skip" });
    expect(validateSignUpPayload("text")).toEqual({ status: "skip" });
    expect(validateSignUpPayload({ name: 1, email: "a@b.com" })).toEqual({
      status: "skip",
    });
    expect(validateSignUpPayload({ name: "张三", email: null })).toEqual({
      status: "skip",
    });
  });

  it("昵称去除空格后必须为 2~20 字符", () => {
    expect(validateSignUpPayload({ name: " 张 ", email: "a@b.com" })).toEqual({
      status: "error",
      message: "昵称需为 2~20 个字符。",
    });
    expect(
      validateSignUpPayload({ name: "a".repeat(20), email: "a@b.com" }),
    ).toMatchObject({ status: "ok" });
    expect(
      validateSignUpPayload({ name: "a".repeat(21), email: "a@b.com" }),
    ).toMatchObject({ status: "error" });
  });

  it("邮箱最长 254 字符（trim 后）", () => {
    const local = "a".repeat(242);
    const email254 = `${local}@example.com`; // 254
    const email255 = `${"a".repeat(243)}@example.com`; // 255

    expect(email254).toHaveLength(254);
    expect(email255).toHaveLength(255);
    expect(
      validateSignUpPayload({ name: "测试", email: `  ${email254}  ` }),
    ).toMatchObject({ status: "ok" });
    expect(
      validateSignUpPayload({ name: "测试", email: email255 }),
    ).toMatchObject({ status: "error" });
  });

  it("规范化昵称与邮箱，并保留其他字段", () => {
    const result = validateSignUpPayload({
      name: "  张三  ",
      email: "  User@Example.COM ",
      role: "ADMIN",
    });

    expect(result).toEqual({
      status: "ok",
      body: {
        name: "张三",
        email: "user@example.com",
        role: "ADMIN",
      },
    });
  });
});

describe("decideAuthRequest（before-hook 决策）", () => {
  it("在 hook 层拒绝 update-user 及其子路径", () => {
    expect(decideAuthRequest("/update-user", { name: "张三" })).toEqual({
      action: "forbidden",
      message: "MVP 不开放资料编辑。",
    });
    expect(decideAuthRequest("/update-user/avatar", {})).toEqual({
      action: "forbidden",
      message: "MVP 不开放资料编辑。",
    });
  });

  it("放行其他端点与相似前缀", () => {
    expect(decideAuthRequest("/sign-in/email", {})).toEqual({
      action: "pass",
    });
    expect(decideAuthRequest("/update-userx", {})).toEqual({
      action: "pass",
    });
    expect(decideAuthRequest("/update-session", {})).toEqual({
      action: "pass",
    });
  });

  it("注册字段非法时返回 reject", () => {
    expect(
      decideAuthRequest("/sign-up/email", {
        name: "a",
        email: "user@example.com",
      }),
    ).toEqual({ action: "reject", message: "昵称需为 2~20 个字符。" });
  });

  it("注册合法时返回替换后的 body", () => {
    expect(
      decideAuthRequest("/sign-up/email", {
        name: "  张三  ",
        email: "USER@Example.com",
      }),
    ).toEqual({
      action: "replace-body",
      body: { name: "张三", email: "user@example.com" },
    });
  });

  it("字段类型异常时交给 Better Auth 的 Zod 校验", () => {
    expect(
      decideAuthRequest("/sign-up/email", { name: 1, email: "user@example.com" }),
    ).toEqual({ action: "pass" });
  });
});
