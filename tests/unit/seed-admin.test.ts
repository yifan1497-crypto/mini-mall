import { describe, expect, it } from "vitest";
import {
  decideSeedAction,
  EXAMPLE_ADMIN_PASSWORD,
  validateSeedCredentials,
} from "@/lib/seed-admin";

const credential = (password: string | null) => ({
  providerId: "credential",
  password,
});

describe("validateSeedCredentials", () => {
  it("拒绝缺失凭据", () => {
    expect(() => validateSeedCredentials(undefined, "password123")).toThrow();
    expect(() => validateSeedCredentials("admin@example.com", undefined)).toThrow();
  });

  it("拒绝公开占位符", () => {
    expect(() =>
      validateSeedCredentials("admin@example.com", EXAMPLE_ADMIN_PASSWORD),
    ).toThrow();
    expect(() =>
      validateSeedCredentials("admin@example.com", "replace-with-any-value"),
    ).toThrow();
  });

  it("密码边界为 8~64 字符", () => {
    expect(() =>
      validateSeedCredentials("admin@example.com", "a".repeat(7)),
    ).toThrow();
    expect(() =>
      validateSeedCredentials("admin@example.com", "a".repeat(65)),
    ).toThrow();
    expect(validateSeedCredentials("admin@example.com", "a".repeat(8))).toEqual({
      email: "admin@example.com",
      password: "a".repeat(8),
    });
    expect(validateSeedCredentials("admin@example.com", "a".repeat(64))).toEqual({
      email: "admin@example.com",
      password: "a".repeat(64),
    });
  });

  it("规范化邮箱", () => {
    expect(
      validateSeedCredentials("  Admin@Example.COM ", "password123"),
    ).toEqual({ email: "admin@example.com", password: "password123" });
  });
});

describe("decideSeedAction：默认拒绝", () => {
  it("账号不存在时创建", () => {
    expect(decideSeedAction(null, false)).toEqual({ action: "create" });
  });

  it("已存在的普通用户绝不提权，即使密码匹配", () => {
    expect(
      decideSeedAction(
        { role: "USER", accounts: [credential("hash")] },
        true,
      ),
    ).toMatchObject({ action: "reject" });
  });

  it("管理员凭据记录必须唯一且含密码", () => {
    expect(
      decideSeedAction({ role: "ADMIN", accounts: [] }, true),
    ).toMatchObject({ action: "reject" });

    expect(
      decideSeedAction(
        { role: "ADMIN", accounts: [credential("hash"), credential("hash2")] },
        true,
      ),
    ).toMatchObject({ action: "reject" });

    expect(
      decideSeedAction(
        { role: "ADMIN", accounts: [credential(null)] },
        true,
      ),
    ).toMatchObject({ action: "reject" });

    expect(
      decideSeedAction(
        {
          role: "ADMIN",
          accounts: [{ providerId: "google", password: "hash" }],
        },
        true,
      ),
    ).toMatchObject({ action: "reject" });
  });

  it("管理员密码不匹配时拒绝修改", () => {
    expect(
      decideSeedAction(
        { role: "ADMIN", accounts: [credential("hash")] },
        false,
      ),
    ).toMatchObject({ action: "reject" });
  });

  it("管理员密码匹配时不做任何修改", () => {
    expect(
      decideSeedAction(
        { role: "ADMIN", accounts: [credential("hash")] },
        true,
      ),
    ).toEqual({ action: "noop" });
  });
});
