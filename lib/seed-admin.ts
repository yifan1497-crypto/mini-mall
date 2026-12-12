/**
 * 管理员种子的纯决策逻辑。
 * 安全原则：默认拒绝 —— 绝不对已存在的普通用户提权，
 * 也不自动重置已存在管理员的密码。
 */

export const EXAMPLE_ADMIN_PASSWORD = "replace-with-a-strong-password";

export interface SeedCredential {
  providerId: string;
  password: string | null;
}

export interface ExistingSeedUser {
  role: string;
  accounts: SeedCredential[];
}

/** 校验种子邮箱与密码格式；返回规范化后的值。 */
export function validateSeedCredentials(
  emailRaw: string | undefined,
  passwordRaw: string | undefined,
): { email: string; password: string } {
  const email = emailRaw?.trim().toLowerCase();
  const password = passwordRaw;

  if (!email || !password) {
    throw new Error(
      "缺少 SEED_ADMIN_EMAIL 或 SEED_ADMIN_PASSWORD，请在 .env.local 中配置。",
    );
  }

  if (
    password === EXAMPLE_ADMIN_PASSWORD ||
    password.startsWith("replace-with-")
  ) {
    throw new Error(
      "SEED_ADMIN_PASSWORD 仍为示例占位符，请生成随机密码后写入 .env.local。",
    );
  }

  if (password.length < 8 || password.length > 64) {
    throw new Error("SEED_ADMIN_PASSWORD 必须为 8~64 个字符。");
  }

  return { email, password };
}

export type SeedDecision =
  | { action: "create" }
  | { action: "noop" }
  | { action: "reject"; reason: string };

/**
 * 根据已存在的用户与密码匹配结果决定种子行为。
 * `passwordMatches` 只在凭据记录合法时才应被计算。
 */
export function decideSeedAction(
  existing: ExistingSeedUser | null,
  passwordMatches: boolean,
): SeedDecision {
  if (!existing) {
    return { action: "create" };
  }

  if (existing.role !== "ADMIN") {
    return {
      action: "reject",
      reason:
        "种子邮箱已被非管理员账号占用；按默认拒绝原则不会自动提权。请人工处理。",
    };
  }

  const credentials = existing.accounts.filter(
    (account) => account.providerId === "credential" && account.password !== null,
  );

  if (credentials.length !== 1 || !credentials[0]?.password) {
    return {
      action: "reject",
      reason:
        "管理员账号的凭据记录异常（需要唯一的 credential 密码记录）；拒绝自动处理。",
    };
  }

  if (!passwordMatches) {
    return {
      action: "reject",
      reason:
        "管理员账号已存在，但密码与 SEED_ADMIN_PASSWORD 不匹配；拒绝自动修改。请人工处理。",
    };
  }

  return { action: "noop" };
}
