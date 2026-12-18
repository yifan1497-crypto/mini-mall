import { describe, expect, it } from "vitest";
import {
  decideAuthRequest,
  EXAMPLE_AUTH_SECRET,
  isForbiddenAuthPath,
  isValidEmail,
  normalizeEmail,
  resolveAuthSecret,
  validateLoginInput,
  validateRegisterInput,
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
  it("只放行注册、登录、登出与读取会话白名单端点", () => {
    for (const allowed of [
      "/sign-up/email",
      "/sign-in/email",
      "/sign-out",
      "/get-session",
      "/get-session?x=1",
    ]) {
      expect(isForbiddenAuthPath(allowed), allowed).toBe(false);
    }
  });

  it("拒绝资料编辑与其他账号管理端点", () => {
    for (const blocked of [
      "/update-user",
      "/update-user/avatar",
      "/change-password",
      "/change-email",
      "/delete-user",
      "/delete-user/callback",
      "/request-password-reset",
      "/reset-password",
      "/send-verification-email",
      "/verify-email",
      "/list-sessions",
      "/revoke-session",
      "/revoke-sessions",
      "/list-accounts",
      "/update-session",
      "/",
    ]) {
      expect(isForbiddenAuthPath(blocked), blocked).toBe(true);
    }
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
  it("在 hook 层拒绝白名单之外的账号端点", () => {
    for (const blocked of [
      "/update-user",
      "/update-user/avatar",
      "/change-password",
      "/change-email",
      "/delete-user",
      "/reset-password",
    ]) {
      expect(decideAuthRequest(blocked, {}), blocked).toEqual({
        action: "forbidden",
        message: "MVP 不开放该账号功能。",
      });
    }
  });

  it("放行白名单端点", () => {
    for (const allowed of [
      "/sign-up/email",
      "/sign-in/email",
      "/sign-out",
      "/get-session",
    ]) {
      expect(decideAuthRequest(allowed, {}), allowed).toEqual({
        action: "pass",
      });
    }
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

describe("M2-01 注册 / 登录表单校验", () => {
  it("normalizeEmail 去除首尾空格并转小写", () => {
    expect(normalizeEmail("  User@Example.COM  ")).toBe("user@example.com");
  });

  it("isValidEmail 校验格式与 254 字符上限", () => {
    expect(isValidEmail("user@example.com")).toBe(true);
    expect(isValidEmail("not-an-email")).toBe(false);
    expect(isValidEmail("a@b")).toBe(false);
    expect(isValidEmail("a b@example.com")).toBe(false);
    expect(isValidEmail(`${"a".repeat(243)}@example.com`)).toBe(false);
  });

  it("注册成功时规范化昵称与邮箱", () => {
    expect(
      validateRegisterInput({
        name: "  咖啡爱好者  ",
        email: "  User@Example.COM ",
        password: "password123",
        confirmPassword: "password123",
      }),
    ).toEqual({
      ok: true,
      values: {
        name: "咖啡爱好者",
        email: "user@example.com",
        password: "password123",
      },
    });
  });

  it("注册字段非法时返回字段级错误", () => {
    expect(
      validateRegisterInput({
        name: "a",
        email: "bad-email",
        password: "short",
        confirmPassword: "different",
      }),
    ).toMatchObject({
      ok: false,
      fieldErrors: {
        name: "昵称需为 2~20 个字符。",
        email: "请输入有效的邮箱地址。",
        password: "密码需为 8~64 个字符。",
        confirmPassword: "两次输入的密码不一致。",
      },
    });
  });

  it("注册边界值：昵称 2/20、密码 8/64 可接受，超出则拒绝", () => {
    const base = {
      name: "ab",
      email: "user@example.com",
      password: "a".repeat(8),
      confirmPassword: "a".repeat(8),
    };
    expect(validateRegisterInput(base).ok).toBe(true);
    expect(
      validateRegisterInput({
        ...base,
        name: "a".repeat(20),
        password: "a".repeat(64),
        confirmPassword: "a".repeat(64),
      }).ok,
    ).toBe(true);
    expect(
      validateRegisterInput({ ...base, name: "a".repeat(21) }),
    ).toMatchObject({ ok: false, fieldErrors: { name: expect.any(String) } });
    expect(
      validateRegisterInput({
        ...base,
        password: "a".repeat(7),
        confirmPassword: "a".repeat(7),
      }),
    ).toMatchObject({ ok: false, fieldErrors: { password: expect.any(String) } });
    expect(
      validateRegisterInput({
        ...base,
        password: "a".repeat(65),
        confirmPassword: "a".repeat(65),
      }),
    ).toMatchObject({ ok: false, fieldErrors: { password: expect.any(String) } });
  });

  it("注册邮箱为空与超长给出字段级提示", () => {
    const longEmail = `${"a".repeat(243)}@example.com`;
    expect(
      validateRegisterInput({
        name: "测试用户",
        email: "",
        password: "password123",
        confirmPassword: "password123",
      }),
    ).toMatchObject({
      ok: false,
      fieldErrors: { email: "请输入邮箱。" },
    });
    expect(
      validateRegisterInput({
        name: "测试用户",
        email: longEmail,
        password: "password123",
        confirmPassword: "password123",
      }),
    ).toMatchObject({
      ok: false,
      fieldErrors: { email: expect.stringContaining("254") },
    });
  });

  it("登录校验规范化邮箱并拒绝非法输入", () => {
    expect(
      validateLoginInput({
        email: "  User@Example.COM ",
        password: "password123",
      }),
    ).toEqual({
      ok: true,
      values: { email: "user@example.com", password: "password123" },
    });

    const failing = [
      { email: "bad-email", password: "password123" },
      { email: "", password: "password123" },
      { email: "user@example.com", password: "" },
      { email: "user@example.com", password: "short" },
      { email: "user@example.com", password: "a".repeat(65) },
    ];

    for (const input of failing) {
      expect(validateLoginInput(input)).toEqual({ ok: false });
    }
  });
});
