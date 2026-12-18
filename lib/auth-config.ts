function parseHttpUrl(raw: string, label: string): URL {
  let url: URL;
  try {
    url = new URL(raw);
  } catch {
    throw new Error(`${label} 不是合法的 URL：${raw}`);
  }

  if (url.protocol !== "http:" && url.protocol !== "https:") {
    throw new Error(`${label} 只允许 http/https 协议。`);
  }
  if (url.username || url.password) {
    throw new Error(`${label} 不允许包含用户名或密码。`);
  }
  if (url.pathname !== "/" || url.search || url.hash) {
    throw new Error(`${label} 只允许站点根地址（origin），不能包含路径或查询参数。`);
  }

  return url;
}

function normalizeOrigin(raw: string, label: string): string {
  return parseHttpUrl(raw.trim(), label).origin;
}

export type AuthSecurityConfig = {
  baseURL: string;
  trustedOrigins: string[];
  useSecureCookies: boolean;
  productionHttpsError?: string;
};

/**
 * 解析 Better Auth 的基础安全配置（纯函数，便于单元测试）：
 * - BETTER_AUTH_URL 必须是合法 http/https 根地址，默认 http://localhost:3000；
 * - BETTER_AUTH_TRUSTED_ORIGINS 可选、逗号分隔，只接受合法 http/https origin，
 *   与 baseURL 去重合并；
 * - 只有 https:// 地址才启用 Secure / __Secure- 会话 Cookie；
 * - 在 Vercel 生产环境如果 baseURL 不是 https，返回明确错误（由 auth.ts 抛出）。
 */
export function resolveAuthSecurityConfig(input: {
  baseURL?: string;
  trustedOriginsEnv?: string;
  nodeEnv?: string;
  isVercel?: boolean;
}): AuthSecurityConfig {
  const rawBaseURL = input.baseURL?.trim() || "http://localhost:3000";
  const baseURL = normalizeOrigin(rawBaseURL, "BETTER_AUTH_URL");

  const origins = new Set<string>([baseURL]);
  const extra = input.trustedOriginsEnv ?? "";

  for (const raw of extra.split(",")) {
    const value = raw.trim();
    if (!value) continue;
    origins.add(normalizeOrigin(value, "BETTER_AUTH_TRUSTED_ORIGINS"));
  }

  const useSecureCookies = baseURL.startsWith("https://");
  const isProductionVercel =
    Boolean(input.isVercel) && input.nodeEnv === "production";
  const productionHttpsError =
    isProductionVercel && !useSecureCookies
      ? "生产环境 BETTER_AUTH_URL 必须使用 https://，以确保会话 Cookie 带 Secure 标记。"
      : undefined;

  return {
    baseURL,
    trustedOrigins: [...origins],
    useSecureCookies,
    ...(productionHttpsError ? { productionHttpsError } : {}),
  };
}
