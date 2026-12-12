/**
 * 认证相关的纯校验规则。
 * 不依赖 Next.js 或数据库，方便 Vitest 直接覆盖；
 * `lib/auth.ts` 只负责把结果转换成 Better Auth 的 APIError。
 */

export const EXAMPLE_AUTH_SECRET = "replace-with-a-random-32-byte-secret";

/** 校验并返回 BETTER_AUTH_SECRET；占位符或过短时拒绝启动。 */
export function resolveAuthSecret(raw: string | undefined): string {
  const secret = (raw ?? "").trim();

  if (
    !secret ||
    secret.length < 32 ||
    secret === EXAMPLE_AUTH_SECRET ||
    secret.startsWith("replace-with-")
  ) {
    throw new Error(
      "BETTER_AUTH_SECRET 未配置、长度不足 32，或仍为示例占位符。请生成随机密钥后写入 .env.local。",
    );
  }

  return secret;
}

/** MVP 不开放资料编辑：拒绝该端点及其子路径。 */
export function isForbiddenAuthPath(path: string): boolean {
  return path === "/update-user" || path.startsWith("/update-user/");
}

export type SignUpPayloadResult =
  | { status: "skip" }
  | { status: "ok"; body: Record<string, unknown> }
  | { status: "error"; message: string };

export type AuthRequestDecision =
  | { action: "forbidden"; message: string }
  | { action: "reject"; message: string }
  | { action: "replace-body"; body: Record<string, unknown> }
  | { action: "pass" };

/** 认证 before-hook 的决策逻辑：可单元测试，auth.ts 只负责抛出 APIError。 */
export function decideAuthRequest(
  path: string,
  body: unknown,
): AuthRequestDecision {
  if (isForbiddenAuthPath(path)) {
    return { action: "forbidden", message: "MVP 不开放资料编辑。" };
  }

  if (path !== "/sign-up/email" || !body) {
    return { action: "pass" };
  }

  const result = validateSignUpPayload(body);

  if (result.status === "error") {
    return { action: "reject", message: result.message };
  }

  if (result.status === "ok") {
    return { action: "replace-body", body: result.body };
  }

  // 类型异常交给 Better Auth 的 Zod 校验返回标准错误。
  return { action: "pass" };
}

/**
 * 校验注册请求的昵称与邮箱。
 * - 非字符串交给 Better Auth 的 Zod 校验处理（skip）。
 * - 昵称 2~20 字符；邮箱 ≤254 字符；两者 trim，邮箱转小写。
 * - PRD §6.4。
 */
export function validateSignUpPayload(body: unknown): SignUpPayloadResult {
  if (!body || typeof body !== "object") {
    return { status: "skip" };
  }

  const { name, email } = body as { name?: unknown; email?: unknown };

  if (typeof name !== "string" || typeof email !== "string") {
    return { status: "skip" };
  }

  const normalizedName = name.trim();
  const normalizedEmail = email.trim().toLowerCase();

  if (normalizedName.length < 2 || normalizedName.length > 20) {
    return { status: "error", message: "昵称需为 2~20 个字符。" };
  }

  if (normalizedEmail.length > 254) {
    return { status: "error", message: "邮箱最长 254 个字符。" };
  }

  return {
    status: "ok",
    body: {
      ...(body as Record<string, unknown>),
      name: normalizedName,
      email: normalizedEmail,
    },
  };
}
