import { describe, expect, it } from "vitest";
import { resolveAuthSecurityConfig } from "@/lib/auth-config";

describe("认证安全配置解析（M4-04）", () => {
  it("默认使用本地 http 地址、不启用 Secure Cookie", () => {
    const config = resolveAuthSecurityConfig({});
    expect(config).toEqual({
      baseURL: "http://localhost:3000",
      trustedOrigins: ["http://localhost:3000"],
      useSecureCookies: false,
    });
  });

  it("https 地址启用 Secure Cookie 并规范化尾斜杠", () => {
    const config = resolveAuthSecurityConfig({
      baseURL: "https://mini-mall.example.com/",
    });
    expect(config.baseURL).toBe("https://mini-mall.example.com");
    expect(config.trustedOrigins).toEqual(["https://mini-mall.example.com"]);
    expect(config.useSecureCookies).toBe(true);
    expect(config.productionHttpsError).toBeUndefined();
  });

  it("合并额外受信任来源：去空格、忽略空项、规范化并去重", () => {
    const config = resolveAuthSecurityConfig({
      baseURL: "https://mini-mall.example.com",
      trustedOriginsEnv:
        " https://preview.example.com/ , , https://mini-mall.example.com, http://localhost:3000 ",
    });
    expect(config.trustedOrigins).toEqual([
      "https://mini-mall.example.com",
      "https://preview.example.com",
      "http://localhost:3000",
    ]);
  });

  it("拒绝非法 baseURL 与非 origin 值", () => {
    for (const invalid of [
      "not-a-url",
      "ftp://example.com",
      "javascript:alert(1)",
      "https://user:pass@example.com",
      "https://example.com/path",
      "https://example.com?query=1",
      "https://example.com#hash",
    ]) {
      expect(
        () => resolveAuthSecurityConfig({ baseURL: invalid }),
        invalid,
      ).toThrow();
    }
  });

  it("拒绝通配符或非法额外受信任来源", () => {
    for (const invalid of [
      "*",
      "ftp://example.com",
      "javascript:alert(1)",
      "https://example.com/path",
      "https://user:pass@example.com",
    ]) {
      expect(
        () =>
          resolveAuthSecurityConfig({
            baseURL: "https://mini-mall.example.com",
            trustedOriginsEnv: invalid,
          }),
        invalid,
      ).toThrow();
    }
  });

  it("仅 Vercel 生产环境要求 https，否则返回明确错误", () => {
    expect(
      resolveAuthSecurityConfig({
        baseURL: "http://localhost:3000",
        nodeEnv: "production",
        isVercel: true,
      }).productionHttpsError,
    ).toContain("https://");

    expect(
      resolveAuthSecurityConfig({
        baseURL: "http://localhost:3000",
        nodeEnv: "production",
        isVercel: false,
      }).productionHttpsError,
    ).toBeUndefined();

    expect(
      resolveAuthSecurityConfig({
        baseURL: "http://localhost:3000",
        nodeEnv: "development",
        isVercel: true,
      }).productionHttpsError,
    ).toBeUndefined();

    expect(
      resolveAuthSecurityConfig({
        baseURL: "https://mini-mall.example.com",
        nodeEnv: "production",
        isVercel: true,
      }).productionHttpsError,
    ).toBeUndefined();
  });
});
